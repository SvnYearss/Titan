import { useState, useEffect } from 'react';
import { Search, Loader, Plus } from 'lucide-react';

interface StockQuote {
    symbol: string;
    shortname?: string;
    longname?: string;
    exchange?: string;
    typeDisp?: string;
}

interface StockSearchProps {
    onSelect: (symbol: string) => void;
}

export function StockSearch({ onSelect }: StockSearchProps) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<StockQuote[]>([]);
    const [loading, setLoading] = useState(false);
    const [debouncedQuery, setDebouncedQuery] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedQuery(query);
        }, 500);
        return () => clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        if (!debouncedQuery) {
            setResults([]);
            return;
        }

        async function search() {
            setLoading(true);
            try {
                // @ts-ignore
                const data = await window.electron.searchStock(debouncedQuery);
                setResults(data);
            } catch (error) {
                console.error(error);
            } finally {
                setLoading(false);
            }
        }
        search();
    }, [debouncedQuery]);

    return (
        <div className="relative">
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search stock (e.g., MSFT, 1155.KL)..."
                    className="w-full pl-10 bg-slate-800/50 border border-slate-700/50 rounded-xl py-3 focus:outline-none focus:border-primary-500/50 transition-colors"
                />
                {loading && (
                    <Loader className="absolute right-3 top-1/2 -translate-y-1/2 text-primary-400 animate-spin" size={18} />
                )}
            </div>

            {results.length > 0 && (
                <div className="absolute z-10 w-full mt-2 bg-slate-800 border border-slate-700 rounded-xl shadow-xl max-h-60 overflow-y-auto">
                    {results.map((result) => (
                        <button
                            key={result.symbol}
                            onClick={() => {
                                onSelect(result.symbol);
                                setQuery('');
                                setResults([]);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-700/50 transition-colors border-b border-slate-700/50 last:border-0 flex items-center justify-between group"
                        >
                            <div>
                                <p className="font-bold text-slate-200">{result.symbol}</p>
                                <p className="text-xs text-slate-400 truncate max-w-[200px]">
                                    {result.shortname || result.longname}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs bg-slate-700 text-slate-300 px-2 py-0.5 rounded">
                                    {result.exchange}
                                </span>
                                <Plus size={16} className="text-primary-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
