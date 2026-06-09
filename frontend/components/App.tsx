"use client";
import { useEffect, useState } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseEther, formatEther } from "viem";
import { ConnectButton } from "./ConnectButton";

const ADDR = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "0x0") as `0x${string}`;
const ABI = [
  { name: "create", type: "function", stateMutability: "payable", inputs: [{ name: "amountPer", type: "uint256" }, { name: "intervalHours", type: "uint256" }], outputs: [] },
  { name: "executeBuy", type: "function", stateMutability: "nonpayable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "topUp", type: "function", stateMutability: "payable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "withdraw", type: "function", stateMutability: "nonpayable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "dueNow", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "bool" }] },
  { name: "getPlan", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "user", type: "address" }, { name: "amountPer", type: "uint256" }, { name: "interval", type: "uint256" }, { name: "deposited", type: "uint256" }, { name: "spent", type: "uint256" }, { name: "lastBuy", type: "uint256" }, { name: "acquired", type: "uint256" }, { name: "active", type: "bool" }, { name: "createdAt", type: "uint256" }] }] },
  { name: "getMyPlans", type: "function", stateMutability: "view", inputs: [{ name: "u", type: "address" }], outputs: [{ type: "uint256[]" }] },
  { name: "totalPlans", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;

function PlanCard({ id }: { id: bigint }) {
  const { data: p, refetch } = useReadContract({ address: ADDR, abi: ABI, functionName: "getPlan", args: [id] });
  const { data: due, refetch: rDue } = useReadContract({ address: ADDR, abi: ABI, functionName: "dueNow", args: [id] });
  const { writeContract, data: txHash, isPending, reset } = useWriteContract();
  const { isSuccess, isLoading } = useWaitForTransactionReceipt({ hash: txHash, query: { enabled: !!txHash } });
  useEffect(() => { if(!isSuccess) return; refetch(); rDue(); reset(); }, [isSuccess]); // eslint-disable-line
  if (!p) return null;
  const busy = isPending || isLoading;
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 space-y-2">
      <div className="flex justify-between"><span className="font-bold">{formatEther(p.amountPer)} USDC / {Number(p.interval)/3600}h</span><span className={`text-xs ${p.active?"text-emerald-400":"text-gray-500"}`}>{p.active?"Active":"Stopped"}</span></div>
      <div className="text-xs text-gray-500">Spent {formatEther(p.spent)} / {formatEther(p.deposited)} · Acquired {Number(formatEther(p.acquired)).toFixed(2)} ARC</div>
      {p.active && <div className="flex gap-2"><button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"executeBuy",args:[id]})} disabled={busy||!due} className="flex-1 py-2 bg-emerald-500 text-black font-bold rounded-lg hover:bg-emerald-400 disabled:opacity-40 text-sm">{busy?"...":due?"Execute Buy":"Not due yet"}</button><button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"withdraw",args:[id]})} disabled={busy} className="px-3 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 text-sm">Stop</button></div>}
    </div>
  );
}

export default function App() {
  const { address, isConnected } = useAccount();
  const [form, setForm] = useState({ amount: "5", hours: "24", deposit: "50" });
  const { data: total } = useReadContract({ address: ADDR, abi: ABI, functionName: "totalPlans" });
  const { data: myPlans, refetch } = useReadContract({ address: ADDR, abi: ABI, functionName: "getMyPlans", args: address ? [address] : undefined, query: { enabled: !!address } });
  const { writeContract, data: txHash, isPending, reset } = useWriteContract();
  const { isSuccess, isLoading: isConfirming } = useWaitForTransactionReceipt({ hash: txHash, query: { enabled: !!txHash } });
  useEffect(() => { if(!isSuccess) return; refetch(); reset(); }, [isSuccess]); // eslint-disable-line
  const busy = isPending || isConfirming;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3"><span className="text-2xl">🔁</span><span className="font-bold text-lg">Arc DCA</span><span className="text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full">{total?.toString() ?? "0"} plans</span></div>
        <ConnectButton />
      </header>
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-8 space-y-6">
        <div className="text-center"><h1 className="text-4xl font-extrabold bg-gradient-to-br from-emerald-400 to-green-500 bg-clip-text text-transparent">DCA 🔁</h1><p className="text-gray-400 text-sm mt-1">Auto-buy ARC on a schedule</p></div>
        {busy && <div className="text-center text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl py-3 animate-pulse">{isPending ? "Confirm in wallet..." : "Processing..."}</div>}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
          <h2 className="font-semibold">New DCA Plan</h2>
          <div className="grid grid-cols-3 gap-3">{[["amount","Per buy (USDC)"],["hours","Every (hours)"],["deposit","Deposit (USDC)"]].map(([k,l])=><div key={k} className="space-y-1"><label className="text-xs text-gray-500 uppercase tracking-wider">{l}</label><input value={(form as any)[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))} type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500" /></div>)}</div>
          <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"create",args:[parseEther(form.amount||"0"),BigInt(form.hours||"1")],value:parseEther(form.deposit||"0")})} disabled={!isConnected||busy} className="w-full py-3 font-bold rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 text-black hover:opacity-90 disabled:opacity-40">{busy?"...":"Start DCA 🔁"}</button>
        </div>
        {myPlans && myPlans.length > 0 && <div className="space-y-3"><h2 className="text-xs text-gray-500 uppercase tracking-widest">My Plans</h2>{myPlans.slice().reverse().map(id => <PlanCard key={id.toString()} id={id} />)}</div>}
      </main>
      <footer className="border-t border-gray-800 py-4 text-center text-gray-600 text-xs">Built on <a href="https://arc.network" target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">Arc Network</a></footer>
    </div>
  );
}
