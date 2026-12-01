import type { AppData, ModuleKey, TeamRole } from './types';
export type BusinessInsightLevel='urgent'|'watch'|'positive'|'info';
export interface BusinessInsight {id:string;level:BusinessInsightLevel;title:string;detail:string;action:ModuleKey;actionLabel:string}
const kes=(n:number)=>'KSh '+new Intl.NumberFormat('en-KE',{maximumFractionDigits:0}).format(Math.max(0,Math.round(n)));
const sum=(a:number[])=>a.reduce((x,y)=>x+y,0);
const balance=(i:AppData['invoices'][number])=>Math.max(0,i.total-i.paid);
function shiftDate(day:string,delta:number){const d=new Date(day+'T12:00:00.000Z');d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10)}
/** Transparent operational signals derived only from saved business data and filtered by role permissions. */
export function buildBusinessInsights(data:AppData,today:string,allowedModules:ModuleKey[],role:TeamRole):BusinessInsight[]{
 const out:BusinessInsight[]=[];const can=(m:ModuleKey)=>allowedModules.includes(m);
 const invoices=data.invoices.filter(i=>i.status!=='draft');
 const weekStart=shiftDate(today,-6),priorStart=shiftDate(today,-13),monthStart=shiftDate(today,-29);
 const recent=invoices.filter(i=>i.date>=weekStart&&i.date<=today),prior=invoices.filter(i=>i.date>=priorStart&&i.date<weekStart);
 const salesNow=sum(recent.map(i=>i.total)),salesPrior=sum(prior.map(i=>i.total));
 if(can('inventory')){
  const zero=data.products.filter(p=>p.quantity<=0),low=data.products.filter(p=>p.quantity>0&&p.quantity<=p.reorderLevel);
  if(zero.length)out.push({id:'stock-out',level:'urgent',title:zero.length+' '+(zero.length===1?'item is':'items are')+' out of stock',detail:zero.slice(0,3).map(p=>p.name).join(', ')+(zero.length>3?' and '+(zero.length-3)+' more':'')+'. Check replenishment before recording another sale.',action:'inventory',actionLabel:'Review stock'});
  if(low.length)out.push({id:'stock-low',level:'watch',title:low.length+' '+(low.length===1?'item is':'items are')+' at or below the reorder level',detail:low.slice(0,3).map(p=>p.name).join(', ')+(low.length>3?' and '+(low.length-3)+' more':'')+'. Review quantities and incoming purchase orders.',action:'inventory',actionLabel:'Review stock'});
 }
 const overdue=invoices.filter(i=>i.dueDate<today&&balance(i)>0),overdueValue=sum(overdue.map(balance));
 if(overdue.length&&(can('sales')||can('accounts'))){const names=[...new Set(overdue.map(i=>i.customer).filter(Boolean))].slice(0,3).join(', ');out.push({id:'overdue-balances',level:'urgent',title:kes(overdueValue)+' in overdue customer balances',detail:overdue.length+' invoice'+(overdue.length===1?' is':'s are')+' past the due date'+(names?': '+names:'')+'. Follow up and record confirmed payments.',action:can('sales')?'sales':'accounts',actionLabel:'Follow up'})}
 else {const open=invoices.filter(i=>balance(i)>0),value=sum(open.map(balance));if(open.length&&(can('sales')||can('accounts')))out.push({id:'open-balances',level:'info',title:kes(value)+' remains to be collected',detail:open.length+' customer invoice'+(open.length===1?' has':'s have')+' an open balance and is not yet overdue.',action:can('sales')?'sales':'accounts',actionLabel:'View balances'})}
 if(can('reports')||can('sales')){
  if(salesPrior>=500&&salesNow<salesPrior*.75&&salesPrior-salesNow>=500){const p=Math.round((1-salesNow/salesPrior)*100);out.push({id:'sales-down',level:'watch',title:'Recorded sales are down '+p+'% over the last 7 days',detail:kes(salesNow)+' this week compared with '+kes(salesPrior)+' in the previous 7 days. Check for missing entries or a real slowdown.',action:can('reports')?'reports':'sales',actionLabel:'Review sales'})}
  else if(salesPrior>=500&&salesNow>salesPrior*1.25&&salesNow-salesPrior>=500){const p=Math.round((salesNow/salesPrior-1)*100);out.push({id:'sales-up',level:'positive',title:'Recorded sales are up '+p+'% over the last 7 days',detail:kes(salesNow)+' this week compared with '+kes(salesPrior)+' in the previous 7 days.',action:can('reports')?'reports':'sales',actionLabel:'View trend'})}
 }
 if(can('reports')&&role!=='Sales'&&role!=='Inventory'){
  const expenseNow=sum(data.expenses.filter(e=>e.date>=weekStart&&e.date<=today).map(e=>e.amount)),expensePrior=sum(data.expenses.filter(e=>e.date>=priorStart&&e.date<weekStart).map(e=>e.amount));
  if(expensePrior>=500&&expenseNow>expensePrior*1.25&&expenseNow-expensePrior>=500){const p=Math.round((expenseNow/expensePrior-1)*100);out.push({id:'expenses-up',level:'watch',title:'Recorded expenses are up '+p+'% over the last 7 days',detail:kes(expenseNow)+' this week compared with '+kes(expensePrior)+' in the previous 7 days. Review the expense register by category.',action:'reports',actionLabel:'Review expenses'})}
 }
 if(can('procurement')||can('accounts')){const due=sum(data.suppliers.map(s=>s.balance));if(due>0)out.push({id:'supplier-payables',level:'info',title:kes(due)+' in recorded supplier balances',detail:'Check agreed payment terms and upcoming deliveries before settling supplier accounts.',action:can('procurement')?'procurement':'accounts',actionLabel:'Review suppliers'})}
 if(can('reports')&&role!=='Sales'&&role!=='Inventory'){
  const rows=invoices.filter(i=>i.date>=monthStart&&i.date<=today),revenue=sum(rows.map(i=>i.total)),cost=sum(rows.flatMap(i=>i.lines.map(line=>line.unitCost*line.quantity)));
  if(rows.length>=3&&revenue>0){const margin=(revenue-cost)/revenue*100;out.push({id:'gross-margin',level:margin<0?'urgent':'info',title:'Recorded gross margin: '+margin.toFixed(1)+'%',detail:'Based on '+rows.length+' posted invoices from the last 30 days and their saved item costs. This excludes other operating expenses.',action:'reports',actionLabel:'View performance'})}
 }
 if(can('payments')&&data.unmatchedReceipts.length)out.push({id:'unmatched-receipts',level:'watch',title:data.unmatchedReceipts.length+' receipt'+(data.unmatchedReceipts.length===1?' needs':'s need')+' matching',detail:'Unmatched receipts are not applied to invoices until an authorised person allocates them.',action:'payments',actionLabel:'Match receipts'});
 if(!out.length&&can('overview')){const has=Boolean(invoices.length||data.products.length||data.expenses.length);const action:ModuleKey=has?'overview':can('sales')?'sales':can('inventory')?'inventory':'overview';out.push({id:'clear-records',level:'info',title:has?'No immediate flags in the saved records':'Start by recording a sale or adding stock',detail:'These signals use only records currently saved in Hesabu. They are not an external credit, tax or compliance assessment.',action,actionLabel:has?'Stay on overview':'Get started'})}
 const rank:Record<BusinessInsightLevel,number>={urgent:0,watch:1,positive:2,info:3};
 return out.filter(x=>can(x.action)).sort((a,b)=>rank[a.level]-rank[b.level]).slice(0,5);
}
