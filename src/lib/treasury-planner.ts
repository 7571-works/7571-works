export type TreasuryBucket = { name: string; percent: number; apy: number; days: number };
export function planTreasury(budget: number, monthlySpend: number, horizon: number, buckets: TreasuryBucket[]) {
  if (!Number.isFinite(budget) || budget <= 0 || budget > 1e12 || !Number.isFinite(monthlySpend) || monthlySpend < 0 || monthlySpend > 1e12 || !Number.isInteger(horizon) || horizon < 1 || horizon > 36 || buckets.length > 10) return null;
  if (buckets.some(b => !Number.isFinite(b.percent) || b.percent < 0 || b.percent > 100 || !Number.isFinite(b.apy) || b.apy <= -1 || b.apy > 10 || !Number.isFinite(b.days) || b.days < 1 || b.days > 3650)) return null;
  const allocatedPercent = buckets.reduce((sum,b) => sum + b.percent, 0);
  if (allocatedPercent > 100) return null;
  const allocations = buckets.map(b => { const principal = budget * b.percent / 100; const proceeds = principal * Math.pow(1+b.apy,b.days/365); return {...b,principal,proceeds,gain:proceeds-principal}; });
  const cash = budget * (100-allocatedPercent) / 100;
  let balance = cash;
  const schedule = Array.from({length:horizon}, (_,i) => {
    const month=i+1;
    const matured=allocations.filter(b=>b.days > i*30 && b.days <= month*30);
    const inflow=matured.reduce((sum,b)=>sum+b.proceeds,0);
    balance += inflow-monthlySpend;
    return {month,inflow,spend:monthlySpend,balance};
  });
  return {allocations,cash,allocated:budget-cash,runway:monthlySpend > 0 ? cash/monthlySpend : null,schedule,firstGap:schedule.find(s=>s.balance < -1e-8)?.month ?? null,lockedAtEnd:allocations.filter(b=>b.days>horizon*30).reduce((s,b)=>s+b.principal,0)};
}
