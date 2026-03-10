import { useEffect, useState } from 'react';
import { X, Globe, TrendingUp, TrendingDown, Clock, Activity } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

interface StockDetailModalProps {
    symbol: string;
    onClose: () => void;
}

type TimeRange = '1d' | '5d' | '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' | 'max';

export function StockDetailModal({ symbol, onClose }: StockDetailModalProps) {
    const [data, setData] = useState<any>(null);
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [range, setRange] = useState<TimeRange>('1y');
    const [isChartLoading, setIsChartLoading] = useState(false);
    const [periodChange, setPeriodChange] = useState<number | null>(null);
    const [periodChangePercent, setPeriodChangePercent] = useState<number | null>(null);

    useEffect(() => {
        if (symbol) {
            loadInitialData();
        }
    }, [symbol]);

    useEffect(() => {
        if (symbol && data) {
            loadHistory(range);
        }
    }, [range, data]); // Added 'data' to dependency array

    async function loadInitialData() {
        setLoading(true);
        try {
            // @ts-ignore
            const result = await window.electron.getStockDetail(symbol);
            setData(result);
            await loadHistory('1d'); // Default to 1d
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    }

    async function loadHistory(selectedRange: TimeRange) {
        setIsChartLoading(true);
        try {
            let interval = '1d';
            if (selectedRange === '1d' || selectedRange === '5d') interval = '15m'; // More granular for short term
            if (selectedRange === 'max') interval = '1mo';

            // @ts-ignore
            const hist = await window.electron.getStockHistory(symbol, selectedRange, interval);
            console.log('[StockDetailModal] Received history:', hist); // DEBUG

            // Transform for chart
            const chartData = hist.map((item: any) => {
                const d = new Date(item.date);
                let displayDate = d.toLocaleDateString();

                // For intraday, show time
                if (selectedRange === '1d' || selectedRange === '5d') {
                    displayDate = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    // For 5d, maybe show Day + Time? e.g. "Mon 10:00"
                    if (selectedRange === '5d') {
                        displayDate = d.toLocaleDateString([], { weekday: 'short' }) + ' ' + displayDate;
                    }
                } else {
                    displayDate = d.toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
                }

                return {
                    date: displayDate,
                    fullDate: item.date,
                    price: item.close,
                };
            }).filter((item: any) => item.price != null); // Filter out nulls

            console.log('[StockDetailModal] Transformed chart data:', chartData); // DEBUG
            setHistory(chartData);

            // Calculate change for the period
            if (chartData.length > 0) {
                const startPrice = chartData[0].price;
                const endPrice = chartData[chartData.length - 1].price;

                if (selectedRange === '1d' && data?.price?.regularMarketChange) {
                    // For 1D, rely on the official daily change from quote if available, as chart data might slightly differ
                    setPeriodChange(data.price.regularMarketChange);
                    setPeriodChangePercent(data.price.regularMarketChangePercent);
                } else {
                    const change = endPrice - startPrice;
                    const percent = change / startPrice;
                    setPeriodChange(change);
                    setPeriodChangePercent(percent);
                }
            } else if (selectedRange === '1d' && data?.price) {
                // Fallback if no chart data
                setPeriodChange(data.price.regularMarketChange);
                setPeriodChangePercent(data.price.regularMarketChangePercent);
            } else {
                setPeriodChange(null);
                setPeriodChangePercent(null);
            }

        } catch (e) {
            console.error(e);
        } finally {
            setIsChartLoading(false);
        }
    }

    if (!symbol) return null;

    const ranges: TimeRange[] = ['1d', '5d', '1mo', '6mo', '1y', '5y', 'max'];

    // Calculate color based on PERIOD change, not always daily change
    // Default to daily if period data not set yet
    const displayChange = periodChange ?? data?.price?.regularMarketChange ?? 0;
    const displayPercent = periodChangePercent ?? data?.price?.regularMarketChangePercent ?? 0;

    const isPositive = displayChange >= 0;
    const color = isPositive ? '#22c55e' : '#ef4444'; // green-500 : red-500

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn">
            <div className="glass-strong rounded-2xl border border-slate-700/50 w-full max-w-5xl shadow-2xl h-[90vh] flex flex-col overflow-hidden">

                {/* Header / Top Bar */}
                <div className="bg-slate-900/90 backdrop-blur-md p-6 border-b border-slate-700/50 flex justify-between items-start z-10 shrink-0">
                    <div>
                        <div className="flex items-center gap-3">
                            <h2 className="text-3xl font-bold text-slate-100 mb-1">{data?.price?.shortName || symbol}</h2>
                            <span className="bg-slate-800 text-slate-400 px-2 py-0.5 rounded text-xs font-medium border border-slate-700">
                                {data?.price?.exchangeName} : {symbol}
                            </span>
                        </div>
                        {data?.summaryDetail?.currency && (
                            <p className="text-sm text-slate-500">
                                {data.summaryProfile?.sector} • {data.summaryProfile?.industry} • {data.summaryDetail.currency}
                            </p>
                        )}
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-800 rounded-full transition-colors text-slate-400 hover:text-white"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                {loading ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                        <Activity className="animate-spin mb-4 text-primary-400" size={32} />
                        <p>Loading market data...</p>
                    </div>
                ) : !data ? (
                    <div className="flex-1 flex items-center justify-center text-red-400">
                        Failed to load data for {symbol}
                    </div>
                ) : (
                    <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
                        {/* Main Grid: Left Chart, Right Stats */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                            {/* Left Column: Price & Chart */}
                            <div className="lg:col-span-2 space-y-6">
                                {/* Price Display */}
                                <div>
                                    <div className="flex items-baseline gap-4">
                                        <h3 className="text-6xl font-bold text-white tracking-tight">
                                            {data.price?.regularMarketPrice?.toFixed(2)}
                                        </h3>
                                        <div className={`flex items-center gap-2 text-xl font-medium px-3 py-1 rounded-lg ${isPositive ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                                            {isPositive ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                                            <span>{displayChange.toFixed(2)}</span>
                                            <span>({(displayPercent * 100).toFixed(2)}%)</span>
                                        </div>
                                    </div>
                                    <p className="text-slate-500 text-sm mt-2 flex items-center gap-2">
                                        <Clock size={14} />
                                        Data as of {new Date().toLocaleTimeString()} • Market {data.price?.marketState}
                                    </p>
                                </div>

                                {/* Chart Container */}
                                <div className="h-[400px] w-full bg-slate-800/20 rounded-xl border border-slate-700/30 p-4 relative">
                                    {isChartLoading && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm z-10 rounded-xl">
                                            <Activity className="animate-spin text-primary-400" />
                                        </div>
                                    )}
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={history} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                                                    <stop offset="95%" stopColor={color} stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.3} />
                                            <XAxis
                                                dataKey="date"
                                                tick={{ fill: '#94a3b8', fontSize: 11 }}
                                                tickLine={{ stroke: '#334155' }}
                                                axisLine={{ stroke: '#334155' }}
                                                minTickGap={30}
                                            />
                                            <YAxis
                                                domain={['auto', 'auto']}
                                                orientation="right"
                                                tick={{ fill: '#94a3b8', fontSize: 11 }}
                                                tickLine={{ stroke: '#334155' }}
                                                axisLine={{ stroke: '#334155' }}
                                                width={40}
                                                tickFormatter={(value) => value.toFixed(2)}
                                            />
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                                                    borderColor: 'rgba(51, 65, 85, 0.5)',
                                                    borderRadius: '8px',
                                                    color: '#f8fafc'
                                                }}
                                                itemStyle={{ color: color }}
                                                formatter={(val: number) => [val.toFixed(2), 'Price']}
                                                labelStyle={{ color: '#94a3b8' }}
                                            />
                                            <Area
                                                type="monotone"
                                                dataKey="price"
                                                stroke={color}
                                                strokeWidth={2}
                                                fillOpacity={1}
                                                fill="url(#colorPrice)"
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>

                                {/* Range Selectors */}
                                <div className="flex gap-1 bg-slate-800/50 p-1 rounded-lg w-fit border border-slate-700/50">
                                    {ranges.map((r) => (
                                        <button
                                            key={r}
                                            onClick={() => setRange(r)}
                                            className={`
                                                px-4 py-1.5 rounded-md text-sm font-medium transition-all
                                                ${range === r
                                                    ? 'bg-primary-500 text-white shadow-lg'
                                                    : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                                                }
                                            `}
                                        >
                                            {r.toUpperCase()}
                                        </button>
                                    ))}
                                </div>

                                {/* Company Profile */}
                                <div className="pt-6 border-t border-slate-700/30">
                                    <h4 className="text-lg font-semibold text-slate-100 mb-3">About</h4>
                                    <p className="text-slate-300 text-sm leading-relaxed max-w-4xl">
                                        {data.summaryProfile?.longBusinessSummary}
                                    </p>
                                    {data.summaryProfile?.website && (
                                        <a
                                            href={data.summaryProfile.website}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 mt-4 text-primary-400 hover:text-primary-300 text-sm font-medium"
                                        >
                                            <Globe size={16} />
                                            Visit Website
                                        </a>
                                    )}
                                </div>
                            </div>

                            {/* Right Column: Key Stats */}
                            <div className="lg:col-span-1">
                                <div className="bg-slate-800/20 rounded-xl border border-slate-700/30 p-6 sticky top-6">
                                    <h4 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-6">Key Statistics</h4>
                                    <div className="space-y-4">
                                        <StatRow label="Market Cap" value={formatLargeNumber(data.price?.marketCap)} />
                                        <StatRow label="Open" value={data.price?.regularMarketOpen?.toFixed(2)} />
                                        <StatRow label="High" value={data.price?.regularMarketDayHigh?.toFixed(2)} />
                                        <StatRow label="Low" value={data.price?.regularMarketDayLow?.toFixed(2)} />
                                        <div className="h-px bg-slate-700/50 my-4" />
                                        <StatRow label="P/E Ratio" value={data.summaryDetail?.trailingPE?.toFixed(2)} />
                                        <StatRow label="Div Yield" value={data.summaryDetail?.dividendYield ? (data.summaryDetail.dividendYield * 100).toFixed(2) + '%' : '-'} />
                                        <StatRow label="52W High" value={data.summaryDetail?.fiftyTwoWeekHigh?.toFixed(2)} />
                                        <StatRow label="52W Low" value={data.summaryDetail?.fiftyTwoWeekLow?.toFixed(2)} />
                                        <div className="h-px bg-slate-700/50 my-4" />
                                        <StatRow label="Volume" value={formatLargeNumber(data.price?.regularMarketVolume)} />
                                        <StatRow label="Avg Vol" value={formatLargeNumber(data.price?.averageDailyVolume3Month)} />
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function StatRow({ label, value }: { label: string, value: string | number }) {
    return (
        <div className="flex justify-between items-center">
            <span className="text-slate-400 text-sm">{label}</span>
            <span className="text-slate-200 font-medium">{value ?? '-'}</span>
        </div>
    );
}

function formatLargeNumber(num: number) {
    if (!num) return '-';
    if (num >= 1.0e+12) return (num / 1.0e+12).toFixed(2) + "T";
    if (num >= 1.0e+9) return (num / 1.0e+9).toFixed(2) + "B";
    if (num >= 1.0e+6) return (num / 1.0e+6).toFixed(2) + "M";
    return num.toLocaleString();
}
