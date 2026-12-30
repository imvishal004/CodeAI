export default function StatsCard({ icon: Icon, label, value, color = "teal" }) {
  const colors = {
    teal: "from-teal-50 to-white border-teal-200 text-teal-700",
    green: "from-green-600/20 to-green-600/5 border-green-500/30 text-green-400",
    red: "from-red-600/20 to-red-600/5 border-red-500/30 text-red-400",
    blue: "from-blue-600/20 to-blue-600/5 border-blue-500/30 text-blue-400",
    yellow: "from-yellow-600/20 to-yellow-600/5 border-yellow-500/30 text-yellow-400",
  };

  return (
    <div className={`bg-white ${colors[color]} border rounded-xl p-5`}>
      <div className="flex items-center gap-3">
        <Icon className="w-8 h-8 opacity-80" />
        <div>
          <p className="text-2xl font-bold text-white">{value}</p>
          <p className="text-sm text-slate-400">{label}</p>
        </div>
      </div>
    </div>
  );
}