import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, TrendingUp, TrendingDown, DollarSign, Sparkles } from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const COLORS = ['#10b981', '#34d399', '#6ee7b7', '#a7f3d0', '#065f46'];
const ASSET_COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6']; // Green, Blue, Purple, Amber, Pink, Teal

export default function DashboardPage() {
    const [stats, setStats] = useState({
        netWorth: 0,
        monthlyIncome: 0,
        monthlyExpense: 0,
        investmentPL: 0,
    });
    const [netWorthTrend, setNetWorthTrend] = useState<any[]>([]);
    const [incomeExpenseTrend, setIncomeExpenseTrend] = useState<any[]>([]);
    const [assetAllocation, setAssetAllocation] = useState<any[]>([]);
    const [incomeBreakdown, setIncomeBreakdown] = useState<any[]>([]);
    const [expenseBreakdown, setExpenseBreakdown] = useState<any[]>([]);

    useEffect(() => {
        loadDashboardData();
        // Set up listener for account updates
        const cleanup = window.electron.onAccountsChanged(() => {
            loadDashboardData();
        });
        return cleanup;
    }, []);

    async function loadDashboardData() {
        try {
            const today = new Date();
            const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
            const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];
            const startOfYear = new Date(today.getFullYear(), 0, 1).toISOString().split('T')[0];

            const trendData = await window.electron.getNetWorthTrend(startOfYear, endOfMonth);
            setNetWorthTrend(trendData);

            const ieTrendData = await window.electron.getIncomeExpenseTrend(startOfYear, endOfMonth);
            setIncomeExpenseTrend(ieTrendData);

            const assetData = await window.electron.getAssetAllocation();
            setAssetAllocation(assetData);

            const incData = await window.electron.getCategoryBreakdown('income', startOfMonth, endOfMonth);
            setIncomeBreakdown(incData);

            const expData = await window.electron.getCategoryBreakdown('expense', startOfMonth, endOfMonth);
            setExpenseBreakdown(expData);

            const incomeStatement = await window.electron.getIncomeStatement(startOfMonth, endOfMonth);

            const totalIncome = incomeStatement.income.reduce((sum: number, item: any) => sum + Math.abs(item.total), 0);
            const totalExpense = incomeStatement.expense.reduce((sum: number, item: any) => sum + Math.abs(item.total), 0);

            const balanceSheet = await window.electron.getBalanceSheet(endOfMonth);
            const totalAssets = balanceSheet.assets.reduce((sum: number, item: any) => sum + item.balance, 0);
            const totalLiabilities = balanceSheet.liabilities.reduce((sum: number, item: any) => sum + Math.abs(item.balance), 0);

            const portfolio = await window.electron.getPortfolio();

            // Calculate Real-Time P&L (match InvestmentsPage logic)
            let realTimePL = portfolio.totalPL || 0;
            let realTimeAssets = totalAssets; // Start with DB assets

            if (portfolio && portfolio.investments) {
                let liveTotalValue = 0;
                let liveTotalCost = 0;
                const investmentAssetValue = portfolio.totalValue || 0;

                // We need to subtract the STALE investment value from total assets first
                // assuming 'totalAssets' included the stale investment portfolio value
                // Actually, balanceSheet.assets usually sums up account balances. 
                // If Investment Accounts are tracked there, we might be double counting or replacing.
                // For simplicity, let's just update the investmentPL stat first.

                // Fetch fresh prices for all investments
                for (const inv of portfolio.investments) {
                    try {
                        let price = inv.currentPrice;
                        let currency = inv.currency || 'MYR';
                        let rate = 1;

                        // Fetch quote
                        const quote = await window.electron.getStockQuote(inv.symbol);
                        if (quote && quote.price) {
                            price = quote.price;
                            currency = quote.currency || currency;
                        }

                        // Get FX rate
                        rate = await window.electron.getExchangeRate(currency, 'MYR');

                        const marketValueMYR = price * inv.quantity * rate;
                        const costMYR = inv.avgCost * inv.quantity * (inv.exchangeRate || rate);

                        liveTotalValue += marketValueMYR;
                        liveTotalCost += costMYR;
                    } catch (e) {
                        console.error('Failed to update price for', inv.symbol);
                        // Fallback to DB values
                        const rate = inv.exchangeRate || 1;
                        liveTotalValue += inv.currentPrice * inv.quantity * rate;
                        liveTotalCost += inv.avgCost * inv.quantity * rate;
                    }
                }

                if (liveTotalCost > 0) {
                    realTimePL = liveTotalValue - liveTotalCost;

                    // FIX: Net Worth Calculation
                    // Previously we tried to add only the P&L difference, assuming the Cost Basis was already in 'totalAssets'.
                    // However, createInvestment does not create accounting entries, so 'totalAssets' usually excludes investments.
                    // Therefore, we must add the full Investment Market Value to the Accounting Net Worth.
                    // This assumes 'totalAssets' tracks Cash/Bank/Real Estate but NOT the Stocks managed in the Investments tab.

                    realTimeAssets = totalAssets + liveTotalValue;

                    // FIX: Asset Allocation
                    // Merge "Stocks/Investments" into the pie chart
                    if (liveTotalValue > 0) {
                        setAssetAllocation(prev => {
                            if (!Array.isArray(prev)) return prev;
                            // Check if we already have an "Investments" or "Stock Portfolio" category
                            const hasInvestments = prev.some(p =>
                                p && p.name && (p.name.includes('Invest') || p.name === 'Stock Portfolio')
                            );
                            if (!hasInvestments) {
                                return [
                                    ...prev,
                                    { name: 'Stock Portfolio', value: liveTotalValue }
                                ];
                            }
                            return prev;
                        });
                    }
                }
            }

            setStats({
                netWorth: realTimeAssets - totalLiabilities,
                monthlyIncome: totalIncome,
                monthlyExpense: totalExpense,
                investmentPL: realTimePL,
            });
        } catch (error) {
            console.error('Failed to load dashboard data:', error);
        }
    }

    const statCards = [
        {
            title: 'Net Worth',
            value: `RM ${stats.netWorth.toLocaleString('en-MY', { minimumFractionDigits: 2 })}`,
            icon: Wallet,
            gradient: 'from-blue-500 to-blue-600',
            bgGradient: 'from-blue-500/10 to-blue-600/10',
            borderColor: 'border-blue-500/30',
            iconBg: 'bg-blue-500/20',
        },
        {
            title: 'Monthly Income',
            value: `RM ${stats.monthlyIncome.toLocaleString('en-MY', { minimumFractionDigits: 2 })}`,
            icon: TrendingUp,
            gradient: 'from-green-500 to-emerald-600',
            bgGradient: 'from-green-500/10 to-emerald-600/10',
            borderColor: 'border-green-500/30',
            iconBg: 'bg-green-500/20',
        },
        {
            title: 'Monthly Expense',
            value: `RM ${stats.monthlyExpense.toLocaleString('en-MY', { minimumFractionDigits: 2 })}`,
            icon: TrendingDown,
            gradient: 'from-red-500 to-rose-600',
            bgGradient: 'from-red-500/10 to-rose-600/10',
            borderColor: 'border-red-500/30',
            iconBg: 'bg-red-500/20',
        },
        {
            title: 'Investment P&L',
            value: `RM ${stats.investmentPL.toLocaleString('en-MY', { minimumFractionDigits: 2 })}`,
            icon: DollarSign,
            gradient: stats.investmentPL >= 0 ? 'from-emerald-500 to-teal-600' : 'from-orange-500 to-amber-600',
            bgGradient: stats.investmentPL >= 0 ? 'from-emerald-500/10 to-teal-600/10' : 'from-orange-500/10 to-amber-600/10',
            borderColor: stats.investmentPL >= 0 ? 'border-emerald-500/30' : 'border-orange-500/30',
            iconBg: stats.investmentPL >= 0 ? 'bg-emerald-500/20' : 'bg-orange-500/20',
        },
    ];

    return (
        <div className="animate-fadeIn">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center gap-3 mb-2">
                    <h1 className="text-4xl font-bold gradient-text">Dashboard</h1>
                    <Sparkles className="text-primary-400" size={28} />
                </div>
                <p className="text-slate-400">Financial Overview & Quick Actions</p>
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                {statCards.map((stat, index) => {
                    const Icon = stat.icon;
                    return (
                        <div
                            key={stat.title}
                            className={`stat-card-glow glass-strong border ${stat.borderColor} rounded-xl p-6 backdrop-blur-sm hover:scale-105 transition-all duration-300 cursor-pointer animate-fadeIn`}
                            style={{ animationDelay: `${index * 100}ms` }}
                        >
                            <div className="flex items-center justify-between mb-4">
                                <p className="text-slate-400 text-sm font-medium uppercase tracking-wider">{stat.title}</p>
                                <div className={`p-3 rounded-xl bg-gradient-to-br ${stat.gradient} shadow-lg`}>
                                    <Icon size={22} className="text-white" />
                                </div>
                            </div>
                            <p className="text-3xl font-bold text-slate-100 mb-1">{stat.value}</p>
                            <div className={`h-1 rounded-full bg-gradient-to-r ${stat.gradient} opacity-50 shimmer`}></div>
                        </div>
                    );
                })}
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">

                {/* Net Worth Trend - Spans 2 cols */}
                <div className="lg:col-span-2 glass-strong rounded-xl p-6 border border-slate-800/50 shadow-2xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-xl font-bold text-slate-100">Net Worth Trend</h2>
                            <p className="text-sm text-slate-400">Wealth Growth</p>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-slate-400 bg-slate-800/50 px-3 py-1 rounded-lg border border-slate-700/50">
                            <div className="w-2 h-2 rounded-full bg-primary-500"></div>
                            Net Worth
                        </div>
                    </div>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={netWorthTrend}>
                                <defs>
                                    <linearGradient id="colorNetWorth" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                <XAxis dataKey="date" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(str) => { const date = new Date(str); return `${date.getMonth() + 1}/${date.getDate()}`; }} />
                                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `RM ${(val / 1000).toFixed(0)}k`} />
                                <Tooltip contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(51, 65, 85, 0.5)', borderRadius: '12px', backdropFilter: 'blur(8px)', color: '#f8fafc' }} itemStyle={{ color: '#60a5fa' }} formatter={(value: number) => [`RM ${value.toLocaleString()}`, 'Net Worth']} labelFormatter={(label) => new Date(label).toLocaleDateString()} />
                                <Area type="monotone" dataKey="netWorth" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorNetWorth)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Asset Allocation - Spans 1 col */}
                <div className="glass-strong rounded-xl p-6 border border-slate-800/50 shadow-2xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-xl font-bold text-slate-100">Asset Allocation</h2>
                            <p className="text-sm text-slate-400">Total Assets Distribution</p>
                        </div>
                    </div>
                    <div className="h-[300px] w-full relative">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie data={assetAllocation} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={5} dataKey="value">
                                    const ASSET_COLORS = ['#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899']; // Emerald, Sky Blue, Violet, Amber, Pink

                                    // ... inside the component
                                    {assetAllocation.map((_, index) => (
                                        <Cell key={`cell-${index}`} fill={ASSET_COLORS[index % ASSET_COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{ backgroundColor: 'rgba(5, 10, 5, 0.95)', borderColor: '#10b981', borderRadius: '8px', color: '#fff' }}
                                    itemStyle={{ color: '#fff' }}
                                    formatter={(value: number) => `RM ${value.toLocaleString()}`}
                                />
                                <Legend />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                            <p className="text-xs text-slate-400">Assets</p>
                        </div>
                    </div>
                </div>

                {/* Cash Flow Section - Row 2 */}

                {/* Income vs Expense Trend */}
                <div className="glass-strong rounded-xl p-6 border border-slate-800/50 shadow-2xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-xl font-bold text-slate-100">Cash Flow Trend</h2>
                            <p className="text-sm text-slate-400">Monthly Overview</p>
                        </div>
                    </div>
                    <div className="h-[250px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={incomeExpenseTrend}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                <XAxis dataKey="month" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `RM ${(val / 1000).toFixed(0)}k`} />
                                <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }} contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(51, 65, 85, 0.5)', borderRadius: '12px', backdropFilter: 'blur(8px)', color: '#f8fafc' }} formatter={(value: number) => [`RM ${value.toLocaleString()}`, '']} />
                                <Legend wrapperStyle={{ paddingTop: '10px' }} />
                                <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
                                <Bar dataKey="expense" name="Expense" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Money In (Income Breakdown) */}
                <div className="glass-strong rounded-xl p-6 border border-slate-800/50 shadow-2xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-xl font-bold text-emerald-400">Money In</h2>
                            <p className="text-sm text-slate-400">Income Breakdown</p>
                        </div>
                        <TrendingUp size={20} className="text-emerald-500" />
                    </div>
                    <div className="h-[250px] w-full relative">
                        {incomeBreakdown.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={incomeBreakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value">
                                        {incomeBreakdown.map((_, index) => (
                                            <Cell key={`cell-inc-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{ backgroundColor: 'rgba(5, 10, 5, 0.95)', borderColor: '#10b981', borderRadius: '8px', color: '#fff' }}
                                        itemStyle={{ color: '#fff' }}
                                        formatter={(value: number) => `RM ${value.toLocaleString()}`}
                                    />
                                    <Legend iconSize={8} wrapperStyle={{ fontSize: '10px' }} layout="vertical" verticalAlign="middle" align="right" />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex items-center justify-center h-full text-slate-500 text-sm">
                                No data available
                            </div>
                        )}
                    </div>
                </div>

                {/* Money Out (Expense Breakdown) */}
                <div className="glass-strong rounded-xl p-6 border border-slate-800/50 shadow-2xl">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-xl font-bold text-rose-400">Money Out</h2>
                            <p className="text-sm text-slate-400">Expenditure Breakdown</p>
                        </div>
                        <TrendingDown size={20} className="text-rose-500" />
                    </div>
                    <div className="h-[250px] w-full relative">
                        {expenseBreakdown.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={expenseBreakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2} dataKey="value">
                                        {expenseBreakdown.map((_, index) => (
                                            <Cell key={`cell-exp-${index}`} fill={['#f87171', '#fb923c', '#fbbf24', '#facc15', '#a3e635'][index % 5]} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{ backgroundColor: 'rgba(5, 10, 5, 0.95)', borderColor: '#ef4444', borderRadius: '8px', color: '#fff' }}
                                        itemStyle={{ color: '#fff' }}
                                        formatter={(value: number) => `RM ${value.toLocaleString()}`}
                                    />
                                    <Legend iconSize={8} wrapperStyle={{ fontSize: '10px' }} layout="vertical" verticalAlign="middle" align="right" />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex items-center justify-center h-full text-slate-500 text-sm">
                                No data available
                            </div>
                        )}
                    </div>
                </div>

            </div>

            {/* Quick Actions */}
            <div className="glass-strong rounded-xl p-6 border border-slate-800/50 shadow-2xl">
                <div className="flex items-center gap-2 mb-6">
                    <h2 className="text-2xl font-semibold text-slate-100">Quick Actions</h2>
                    <div className="flex-1 h-px bg-gradient-to-r from-slate-700 to-transparent"></div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Link to="/ledger">
                        <button className="w-full btn-premium text-white rounded-xl p-4 font-medium transition-all hover:scale-105 hover:shadow-2xl hover:shadow-primary-500/50">
                            New Transaction
                        </button>
                    </Link>
                    <Link to="/reports">
                        <button className="w-full bg-slate-800/50 hover:bg-slate-700/70 border border-slate-700/50 text-slate-300 hover:text-slate-100 rounded-xl p-4 font-medium transition-all hover:scale-105 backdrop-blur-sm">
                            View Reports
                        </button>
                    </Link>
                    <Link to="/settings">
                        <button className="w-full bg-slate-800/50 hover:bg-slate-700/70 border border-slate-700/50 text-slate-300 hover:text-slate-100 rounded-xl p-4 font-medium transition-all hover:scale-105 backdrop-blur-sm">
                            Import Bills
                        </button>
                    </Link>
                    <Link to="/settings">
                        <button className="w-full bg-slate-800/50 hover:bg-slate-700/70 border border-slate-700/50 text-slate-300 hover:text-slate-100 rounded-xl p-4 font-medium transition-all hover:scale-105 backdrop-blur-sm">
                            Data Backup
                        </button>
                    </Link>
                </div>
            </div>
        </div>
    );
}
