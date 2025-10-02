import React, { useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

// --- Helper utils ---
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const fmt0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

// Convert effective annual rate (APY) to equivalent monthly periodic rate
const apyToMonthly = (apy: number) => Math.pow(1 + apy, 1 / 12) - 1;

// Convert annual appreciation to monthly (geometric), allowing negatives > -100%
const annualToMonthlyGrowth = (annual: number) => {
  const base = 1 + annual;
  if (base <= 0.000001) return -0.999999; // avoid invalid pow
  return Math.pow(base, 1 / 12) - 1;
};

export default function App() {
  // --- Brand palette (ForYield-inspired) ---
  const palette = {
    bg: "#0B1220", // deep blue-black
    primary: "#0E2A47", // navy
    accent: "#00C2A8", // teal
    lineValue: "#0E2A47",
    linePrice: "#00C2A8",
    lineInvested: "#94A3B8", // slate-400
  };

  // --- Theme ---
  const [isDark, setIsDark] = useState(false);

  // --- Inputs ---
  const [initialCapital, setInitialCapital] = useState(100000); // in fiat
  const [monthlyContribution, setMonthlyContribution] = useState(2000); // in fiat
  const [years, setYears] = useState(5);
  const [btcStartPrice, setBtcStartPrice] = useState(60000); // fiat per BTC
  const [btcAnnualAppreciationPct, setBtcAnnualAppreciationPct] = useState(10); // % annual, can be negative
  const [yieldApyPct, setYieldApyPct] = useState(6); // % effective APY from ForYield

  // --- Fees (only Exit fee requested) ---
  const [exitFeePct, setExitFeePct] = useState(0.0); // % at redemption on portfolio value

  const months = years * 12;

  const results = useMemo(() => {
    const rPriceMonth = annualToMonthlyGrowth(btcAnnualAppreciationPct / 100);
    const rYieldMonth = apyToMonthly(yieldApyPct / 100);

    const exitFee = clamp(exitFeePct / 100, 0, 1);

    // BTC price each month
    const priceSeries: number[] = Array.from({ length: months + 1 }, (_, k) =>
      btcStartPrice * Math.pow(1 + rPriceMonth, k)
    );

    // Invested (no entry fees anymore)
    let investedGross = initialCapital;

    // BTC units
    let btcNoYield = initialCapital / btcStartPrice; // without yield (for decomposition)
    let btcWithYield = btcNoYield; // with yield compounding

    const rows: any[] = [];

    // Snapshot at t=0
    rows.push({
      month: 0,
      label: "0",
      btcPrice: priceSeries[0],
      btcUnits: btcWithYield,
      value: btcWithYield * priceSeries[0],
      investedGross,
    });

    for (let k = 1; k <= months; k++) {
      // Apply yield compounding to current BTC units first
      btcWithYield *= 1 + rYieldMonth;

      const priceK = priceSeries[k];
      if (monthlyContribution > 0) {
        investedGross += monthlyContribution;
        const btcFromContribution = monthlyContribution / priceK;
        btcNoYield += btcFromContribution;
        btcWithYield += btcFromContribution;
      }

      rows.push({
        month: k,
        label: `${k}`,
        btcPrice: priceK,
        btcUnits: btcWithYield,
        value: btcWithYield * priceK,
        investedGross,
      });
    }

    // Final values (before exit fee)
    const finalPriceGross = priceSeries[months];
    const finalUnitsGross = btcWithYield;
    const grossFinalValue = finalUnitsGross * finalPriceGross;

    // Exit fee applied on gross value
    const exitFeeEUR = exitFee * grossFinalValue;
    const finalNetValue = grossFinalValue - exitFeeEUR;

    // Decomposition: units due to yield (extra BTC minted by yield)
    const extraUnitsFromYield = Math.max(finalUnitsGross - btcNoYield, 0);
    const yieldValueComponent = extraUnitsFromYield * finalPriceGross;

    return {
      priceSeries,
      rows,
      finalPriceGross,
      finalUnitsGross,
      grossFinalValue,
      investedGross,
      exitFeeEUR,
      finalNetValue,
      yieldValueComponent,
      palette,
      isDark,
    };
  }, [btcAnnualAppreciationPct, btcStartPrice, exitFeePct, initialCapital, isDark, months, monthlyContribution, yieldApyPct]);

  const {
    rows,
    finalNetValue,
    grossFinalValue,
    finalPriceGross,
    finalUnitsGross,
    investedGross,
    exitFeeEUR,
    yieldValueComponent,
    palette: pal,
  } = results;

  return (
    <div className={`${isDark ? "dark" : ""}`}>
      <div className="min-h-screen w-full bg-gray-50 text-gray-900 dark:bg-[#0B1220] dark:text-gray-100 transition-colors">
        <div className="max-w-6xl mx-auto p-6">
          <header className="mb-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight" style={{color: pal.primary}}>BTC Growth + ForYield Interest Simulator</h1>
                <p className="text-sm mt-1 text-[#516173] dark:text-slate-300">Modélisez l'évolution d'un capital en fonction de l'appréciation/dépréciation du Bitcoin, d'un rendement annuel (APY) type ForYield, avec versements mensuels. <strong>Frais : sortie uniquement.</strong></p>
              </div>
              <button
                onClick={() => setIsDark(v => !v)}
                className="shrink-0 rounded-xl px-3 py-2 text-sm border dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Basculer mode sombre"
              >
                {isDark ? "☾ Mode sombre" : "☀ Mode clair"}
              </button>
            </div>
          </header>

          {/* Controls */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-transparent dark:border-slate-800">
              <h2 className="font-medium mb-3" style={{color: pal.primary}}>Paramètres</h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col text-sm">Capital initial (€)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={initialCapital}
                    onChange={e => setInitialCapital(clamp(parseFloat(e.target.value || "0"), 0, 1e12))} />
                </label>
                <label className="flex flex-col text-sm">Versement mensuel (€)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={monthlyContribution}
                    onChange={e => setMonthlyContribution(clamp(parseFloat(e.target.value || "0"), 0, 1e10))} />
                </label>
                <label className="flex flex-col text-sm">Horizon (années)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={years}
                    onChange={e => setYears(clamp(parseInt(e.target.value || "0"), 1, 50))} />
                </label>
                <label className="flex flex-col text-sm">Prix BTC de départ (€)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={btcStartPrice}
                    onChange={e => setBtcStartPrice(clamp(parseFloat(e.target.value || "0"), 1, 1e9))} />
                </label>
                <label className="flex flex-col text-sm">Appréciation BTC annuelle (%)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={btcAnnualAppreciationPct}
                    onChange={e => setBtcAnnualAppreciationPct(clamp(parseFloat(e.target.value || "0"), -99.0, 500))} />
                </label>
                <label className="flex flex-col text-sm">Rendement APY ForYield (%)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={yieldApyPct}
                    onChange={e => setYieldApyPct(clamp(parseFloat(e.target.value || "0"), 0, 100))} />
                </label>
              </div>

              <h3 className="font-medium mt-4 mb-2" style={{color: pal.primary}}>Frais</h3>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col text-sm">Frais de sortie (%)
                  <input type="number" className="mt-1 rounded-xl border p-2 bg-white dark:bg-slate-800 dark:border-slate-700" value={exitFeePct}
                    onChange={e => setExitFeePct(clamp(parseFloat(e.target.value || "0"), 0, 20))} />
                </label>
                <div />
                <div />
              </div>

              <p className="text-xs mt-3 text-slate-600 dark:text-slate-400">Hypothèses: rendement composé <strong>mensuellement</strong> sur les unités BTC ; contributions converties au prix du mois ; croissance du prix BTC <strong>géométrique</strong>. En fin d'horizon: <em>frais de sortie uniquement</em> appliqués sur la valeur brute.</p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-teal-400/60 dark:border-teal-500/40">
                <p className="text-xs text-slate-600 dark:text-slate-400">Valeur finale <em>après frais</em></p>
                <p className="text-2xl font-semibold" style={{color: pal.primary}}>€ {fmt0.format(finalNetValue)}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm">
                <p className="text-xs text-slate-600 dark:text-slate-400">Valeur finale <em>brute</em></p>
                <p className="text-2xl font-semibold">€ {fmt0.format(grossFinalValue)}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm">
                <p className="text-xs text-slate-600 dark:text-slate-400">Total investi</p>
                <p className="text-2xl font-semibold">€ {fmt0.format(investedGross)}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm">
                <p className="text-xs text-slate-600 dark:text-slate-400">Frais de sortie</p>
                <p className="text-2xl font-semibold">€ {fmt0.format(exitFeeEUR)}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm col-span-2">
                <p className="text-xs text-slate-600 dark:text-slate-400">Valeur due au rendement (via unités BTC en plus)</p>
                <p className="text-xl font-semibold">€ {fmt0.format(yieldValueComponent)}</p>
              </div>
            </div>
          </section>

          {/* Chart */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm mb-6 border border-transparent dark:border-slate-800">
            <h2 className="font-medium mb-4" style={{color: pal.primary}}>Évolution du portefeuille (brut)</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickFormatter={(v) => `${v}m`} />
                  <YAxis yAxisId="left" />
                  <Tooltip formatter={(v: any, name: any) => {
                    if (name === "value") return [
                      `€ ${fmt0.format(Number(v))}`,
                      "Valeur brute",
                    ];
                    if (name === "btcPrice") return [
                      `€ ${fmt2.format(Number(v))}`,
                      "Prix BTC",
                    ];
                    if (name === "btcUnits") return [
                      `${fmt2.format(Number(v))} BTC`,
                      "Unités BTC",
                    ];
                    if (name === "investedGross") return [
                      `€ ${fmt0.format(Number(v))}`,
                      "Investi",
                    ];
                    return [v, name];
                  }} />
                  <Legend />
                  <Line yAxisId="left" type="monotone" dataKey="value" name="Valeur brute (€)" dot={false} strokeWidth={2} stroke={pal.lineValue} />
                  <Line yAxisId="left" type="monotone" dataKey="btcPrice" name="Prix BTC (€)" dot={false} strokeDasharray="6 4" stroke={pal.linePrice} />
                  <Line yAxisId="left" type="monotone" dataKey="investedGross" name="Investi (€)" dot={false} strokeDasharray="2 4" stroke={pal.lineInvested} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Table */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-transparent dark:border-slate-800">
            <h2 className="font-medium mb-3" style={{color: pal.primary}}>Tableau (aperçu)</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 dark:text-slate-400">
                    <th className="py-2 pr-4">Mois</th>
                    <th className="py-2 pr-4">Prix BTC (€)</th>
                    <th className="py-2 pr-4">Unités BTC</th>
                    <th className="py-2 pr-4">Valeur brute (€)</th>
                    <th className="py-2">Investi (€)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 24).map((r) => (
                    <tr key={r.month} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="py-2 pr-4">{r.month}</td>
                      <td className="py-2 pr-4">€ {fmt2.format(r.btcPrice)}</td>
                      <td className="py-2 pr-4">{fmt2.format(r.btcUnits)}</td>
                      <td className="py-2 pr-4">€ {fmt0.format(r.value)}</td>
                      <td className="py-2">€ {fmt0.format(r.investedGross)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">Affichage limité aux 24 premiers mois pour l'aperçu. Export CSV à prévoir (v2).</p>
            </div>
          </section>

          <footer className="text-xs mt-6 text-slate-600 dark:text-slate-400">
            <p>
              *Simulation éducative. Les performances passées ne préjugent pas des performances futures. Ceci n'est pas un conseil en investissement. Hypothèse de frais : <em>sortie uniquement</em> à la fin de l'horizon.
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
