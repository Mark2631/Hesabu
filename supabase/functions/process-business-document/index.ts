// Hesabu document reader. AI output is stored as a draft suggestion only.
// It never creates invoices, expenses, payments or stock movements.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const getEnv = (name: string) => Deno.env.get(name) ?? "";

function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

const extractionSchema = {
  type: "object",
  properties: {
    documentType: { type: "string", enum: ["sales_record", "expense_receipt", "supplier_invoice", "other"] },
    merchant: { type: "string" },
    documentDate: { type: "string", description: "Date exactly as printed, or an empty string." },
    currency: { type: "string", description: "Currency code or symbol exactly as shown, or an empty string." },
    subtotal: { type: "string", description: "Amount as printed, without currency symbol, or an empty string." },
    tax: { type: "string", description: "Tax amount as printed, or an empty string." },
    total: { type: "string", description: "Final total as printed, or an empty string." },
    paymentMethod: { type: "string" },
    reference: { type: "string" },
    transactions: {
      type: "array",
      description: "Every distinct business activity recorded on the page. One row per transaction; never combine separate sales.",
      items: {
        type: "object",
        properties: {
          activityType: { type: "string", enum: ["sale", "expense", "purchase", "stock_in", "stock_out", "customer_credit", "customer_payment", "supplier_payment", "other"] },
          date: { type: "string" }, description: { type: "string" }, counterparty: { type: "string" },
          quantity: { type: "string" }, unit: { type: "string" }, unitPrice: { type: "string" },
          amount: { type: "string" }, paymentMethod: { type: "string" }, reference: { type: "string" },
          notes: { type: "string" }, confidence: { type: "string", enum: ["low", "medium", "high"] }
        },
        required: ["activityType", "date", "description", "counterparty", "quantity", "unit", "unitPrice", "amount", "paymentMethod", "reference", "notes", "confidence"]
      }
    },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: "string" },
          unitPrice: { type: "string" },
          lineTotal: { type: "string" },
        },
        required: ["name", "quantity", "unitPrice", "lineTotal"],
      },
    },
    notes: { type: "string" },
    uncertainties: { type: "array", items: { type: "string" } },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
  required: ["documentType", "merchant", "documentDate", "currency", "subtotal", "tax", "total", "paymentMethod", "reference", "transactions", "items", "notes", "uncertainties", "confidence"],
};

function cleanExtraction(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("The document reader returned an invalid result.");
  const source = value as Record<string, unknown>;
  const text = (key: string) => typeof source[key] === "string" ? String(source[key]).slice(0, 500) : "";
  const items = Array.isArray(source.items) ? source.items.slice(0, 50).map((raw) => {
    const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    return {
      name: typeof row.name === "string" ? row.name.slice(0, 160) : "",
      quantity: typeof row.quantity === "string" ? row.quantity.slice(0, 40) : "",
      unitPrice: typeof row.unitPrice === "string" ? row.unitPrice.slice(0, 40) : "",
      lineTotal: typeof row.lineTotal === "string" ? row.lineTotal.slice(0, 40) : "",
    };
  }) : [];
  const transactions = Array.isArray(source.transactions) ? source.transactions.slice(0, 100).map((raw) => {
    const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const field = (key: string) => typeof row[key] === "string" ? String(row[key]).slice(0, 240) : "";
    const types = ["sale", "expense", "purchase", "stock_in", "stock_out", "customer_credit", "customer_payment", "supplier_payment", "other"];
    return {
      activityType: types.includes(field("activityType")) ? field("activityType") : "other",
      date: field("date"), description: field("description"), counterparty: field("counterparty"),
      quantity: field("quantity"), unit: field("unit"), unitPrice: field("unitPrice"),
      amount: field("amount"), paymentMethod: field("paymentMethod"), reference: field("reference"),
      notes: field("notes"),
      confidence: ["low", "medium", "high"].includes(field("confidence")) ? field("confidence") : "low",
    };
  }) : [];
  const documentType = ["sales_record", "expense_receipt", "supplier_invoice", "other"].includes(String(source.documentType))
    ? String(source.documentType) : "other";
  const confidence = ["low", "medium", "high"].includes(String(source.confidence)) ? String(source.confidence) : "low";
  return {
    documentType,
    merchant: text("merchant"),
    documentDate: text("documentDate"),
    currency: text("currency"),
    subtotal: text("subtotal"),
    tax: text("tax"),
    total: text("total"),
    paymentMethod: text("paymentMethod"),
    reference: text("reference"),
    items,
    transactions,
    notes: text("notes"),
    uncertainties: Array.isArray(source.uncertainties) ? source.uncertainties.slice(0, 12).map(item => String(item).slice(0, 240)) : [],
    confidence,
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = getEnv("SUPABASE_URL").replace(/\/$/, "");
  const anonKey = getEnv("SUPABASE_ANON_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const geminiKey = getEnv("GOOGLE_GEMINI_API_KEY");
  const model = getEnv("GOOGLE_GEMINI_MODEL") || "gemini-2.5-flash";
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "The document service is not configured." }, 503);
  if (!geminiKey) return json({ error: "Document reading is not enabled yet. Your photo is saved safely; you can add the Google AI key later." }, 503);

  const authorization = request.headers.get("Authorization") ?? "";
  const accessToken = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!accessToken) return json({ error: "Sign in again to read this document." }, 401);

  let body: { businessId?: string; documentId?: string };
  try { body = await request.json(); } catch { return json({ error: "A valid document request is required." }, 400); }
  if (!body.businessId || !body.documentId) return json({ error: "Business and document details are required." }, 400);

  const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { apikey: anonKey, Authorization: "Bearer " + accessToken },
  });
  if (!userResponse.ok) return json({ error: "Your session has expired. Sign in again." }, 401);
  const user = await userResponse.json();
  if (!user?.id) return json({ error: "Your session could not be verified." }, 401);

  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json",
  };
  const memberQuery = new URLSearchParams({
    select: "business_id",
    business_id: "eq." + body.businessId,
    user_id: "eq." + user.id,
    status: "eq.active",
    limit: "1",
  });
  const memberResponse = await fetch(supabaseUrl + "/rest/v1/business_members?" + memberQuery, { headers: serviceHeaders });
  if (!memberResponse.ok) return json({ error: "Business access could not be checked." }, 500);
  const memberships = await memberResponse.json();
  if (!Array.isArray(memberships) || !memberships.length) return json({ error: "You do not have access to this business." }, 403);

  const documentQuery = new URLSearchParams({
    select: "id,business_id,object_path,content_type,size_bytes,processing_status,extraction_status,extraction_attempts,extraction_started_at,extracted_data",
    id: "eq." + body.documentId,
    business_id: "eq." + body.businessId,
    limit: "1",
  });
  const documentResponse = await fetch(supabaseUrl + "/rest/v1/business_documents?" + documentQuery, { headers: serviceHeaders });
  if (!documentResponse.ok) return json({ error: "The saved document could not be loaded." }, 500);
  const documents = await documentResponse.json();
  const document = Array.isArray(documents) ? documents[0] : null;
  if (!document) return json({ error: "This document does not belong to the selected business." }, 404);
  if (document.processing_status === "archived") return json({ error: "Archived documents cannot be read. Restore the document first." }, 409);
  if (document.extraction_status === "ready" && document.extracted_data) return json({ extraction: document.extracted_data, cached: true });
  if (Number(document.extraction_attempts ?? 0) >= 5) return json({ error: "This document has reached its retry limit. Contact Hesabu support." }, 429);
  if (document.extraction_status === "processing" && document.extraction_started_at) {
    const age = Date.now() - new Date(document.extraction_started_at).getTime();
    if (Number.isFinite(age) && age < 5 * 60 * 1000) return json({ error: "This document is already being read. Wait a moment and refresh." }, 409);
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(document.content_type) || Number(document.size_bytes) > 8 * 1024 * 1024) {
    return json({ error: "This file type or size cannot be processed." }, 415);
  }

  const claimResponse = await fetch(supabaseUrl + "/rest/v1/business_documents?" + new URLSearchParams({ id: "eq." + body.documentId, business_id: "eq." + body.businessId }), {
    method: "PATCH",
    headers: { ...serviceHeaders, Prefer: "return=minimal" },
    body: JSON.stringify({
      extraction_status: "processing",
      extraction_started_at: new Date().toISOString(),
      extraction_attempts: Number(document.extraction_attempts ?? 0) + 1,
      extraction_error: null,
    }),
  });
  if (!claimResponse.ok) return json({ error: "The document could not be prepared for reading." }, 500);

  try {
    const signedResponse = await fetch(supabaseUrl + "/storage/v1/object/sign/business-photos/" + encodePath(document.object_path), {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({ expiresIn: 90 }),
    });
    if (!signedResponse.ok) throw new Error("The saved image could not be opened.");
    const signedPayload = await signedResponse.json();
    const signedPath = signedPayload.signedURL ?? signedPayload.signedUrl;
    if (typeof signedPath !== "string") throw new Error("A secure image link could not be created.");
    const signedUrl = signedPath.startsWith("http") ? signedPath : supabaseUrl + "/storage/v1" + (signedPath.startsWith("/") ? signedPath : "/" + signedPath);
    const fileResponse = await fetch(signedUrl);
    if (!fileResponse.ok) throw new Error("The saved image could not be opened.");
    const bytes = new Uint8Array(await fileResponse.arrayBuffer());
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("The saved image is empty or too large.");

    const prompt = [
      "You are reading a photographed business record for a small business.",
      "It may be a handwritten daily trading book, cashbook, expense book, stock book, customer credit ledger, supplier ledger, receipt or invoice.",
      "Extract EVERY distinct transaction visible into the transactions array. One row per transaction, preserving page order. A page may contain many transactions.",
      "Classify each as sale, expense, purchase, stock_in, stock_out, customer_credit, customer_payment, supplier_payment or other.",
      "For a daily sales book, each sale row is a separate transaction. Never collapse all rows into one daily total.",
      "Extract only visible information. Never invent dates, people, items, quantities, amounts or payment methods. Use empty strings when unknown.",
      "Preserve amount digits as written. Do not calculate or silently correct totals. Report discrepancies in uncertainties.",
      "A customer credit sale and its later payment are separate activities. A payment entry is not automatically a new sale.",
      "If handwriting or a number is unclear, add a short uncertainty note and lower confidence.",
      "Do not treat this document as proof that a payment happened. Do not infer payment status.",
      "This is an extraction draft for a human to check; never create or post accounting records.",
    ].join(" ");

    const aiResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [
            { inline_data: { mime_type: document.content_type, data: toBase64(bytes) } },
            { text: prompt },
          ],
        }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 1800,
          responseMimeType: "application/json",
          responseJsonSchema: extractionSchema,
        },
      }),
    });
    if (!aiResponse.ok) throw new Error("Google document reading is temporarily unavailable.");
    const aiPayload = await aiResponse.json();
    const responseText = aiPayload?.candidates?.[0]?.content?.parts?.find((part: { text?: string }) => typeof part.text === "string")?.text;
    if (typeof responseText !== "string") throw new Error("The document reader returned no readable result.");
    const extraction = cleanExtraction(JSON.parse(responseText));

    const saveResponse = await fetch(supabaseUrl + "/rest/v1/business_documents?" + new URLSearchParams({ id: "eq." + body.documentId, business_id: "eq." + body.businessId }), {
      method: "PATCH",
      headers: { ...serviceHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({
        extraction_status: "ready",
        extracted_data: extraction,
        extracted_at: new Date().toISOString(),
        extraction_error: null,
      }),
    });
    if (!saveResponse.ok) throw new Error("The extracted details could not be saved for review.");
    return json({ extraction, cached: false });
  } catch (error) {
    const safeMessage = error instanceof Error ? error.message : "The document could not be read.";
    await fetch(supabaseUrl + "/rest/v1/business_documents?" + new URLSearchParams({ id: "eq." + body.documentId, business_id: "eq." + body.businessId }), {
      method: "PATCH",
      headers: { ...serviceHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({ extraction_status: "failed", extraction_error: safeMessage.slice(0, 240) }),
    });
    return json({ error: safeMessage }, 422);
  }
});
