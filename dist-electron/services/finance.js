"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FinanceService = void 0;
const yahoo_finance2_1 = __importDefault(require("yahoo-finance2"));
class FinanceService {
    constructor() {
        // Probe result indicated that yf might be a Class, or the default export is the Class.
        // We will try to instantiate it if it looks like a constructor, otherwise use it as is.
        try {
            // @ts-ignore
            this.yf = new yahoo_finance2_1.default();
        }
        catch (e) {
            // If 'yahooFinance' is not a constructor, maybe it's the singleton instance already.
            this.yf = yahoo_finance2_1.default;
        }
    }
    async search(query) {
        try {
            const results = await this.yf.search(query);
            if (results && results.quotes) {
                return results.quotes.filter((q) => q.isYahooFinance);
            }
            return [];
        }
        catch (error) {
            console.error('Finance search error:', error);
            return [];
        }
    }
    async getQuote(symbol) {
        if (!symbol) {
            console.warn('FinanceService: getQuote called with empty symbol');
            return null;
        }
        try {
            const quote = await this.yf.quote(symbol);
            if (!quote)
                return null;
            return {
                symbol: quote.symbol,
                price: quote.regularMarketPrice,
                currency: quote.currency,
                name: quote.longName || quote.shortName,
                change: quote.regularMarketChange,
                changePercent: quote.regularMarketChangePercent
            };
        }
        catch (error) {
            console.error(`Failed to get quote for ${symbol}:`, error);
            // Don't throw, just return null so the UI can continue
            return null;
        }
    }
    async getExchangeRate(from, to) {
        if (!from || !to || from === to)
            return 1;
        const symbol = `${from}${to}=X`;
        try {
            const result = await this.yf.quote(symbol);
            return result.regularMarketPrice || 1;
        }
        catch (error) {
            // Quiet fail for FX
            try {
                const inverseSymbol = `${to}${from}=X`;
                const inverseResult = await this.yf.quote(inverseSymbol);
                if (inverseResult.regularMarketPrice)
                    return 1 / inverseResult.regularMarketPrice;
            }
            catch (e) { }
            return 1;
        }
    }
    /**
     * Get detailed stock info (Profile, Stats, etc.)
     */
    async getStockDetail(symbol) {
        if (!symbol)
            return null;
        try {
            // Fetch multiple modules for a "full page" experience
            const result = await this.yf.quoteSummary(symbol, {
                modules: ['price', 'summaryDetail', 'summaryProfile', 'financialData', 'defaultKeyStatistics']
            });
            return result;
        }
        catch (error) {
            console.error(`Failed to get details for ${symbol}:`, error);
            return null;
        }
    }
    /**
     * Get historical data for charts
     */
    async getStockHistory(symbol, range, interval) {
        if (!symbol)
            return null;
        try {
            // Calculate start date based on range
            const endDate = new Date();
            let startDate = new Date();
            switch (range) {
                case '1d':
                    startDate.setDate(endDate.getDate() - 1);
                    break; // 1 day ago
                case '5d':
                    startDate.setDate(endDate.getDate() - 5);
                    break; // 5 days ago
                case '1mo':
                    startDate.setMonth(endDate.getMonth() - 1);
                    break;
                case '3mo':
                    startDate.setMonth(endDate.getMonth() - 3);
                    break;
                case '6mo':
                    startDate.setMonth(endDate.getMonth() - 6);
                    break;
                case '1y':
                    startDate.setFullYear(endDate.getFullYear() - 1);
                    break;
                case '2y':
                    startDate.setFullYear(endDate.getFullYear() - 2);
                    break;
                case '5y':
                    startDate.setFullYear(endDate.getFullYear() - 5);
                    break;
                case '10y':
                    startDate.setFullYear(endDate.getFullYear() - 10);
                    break;
                case 'ytd':
                    startDate = new Date(new Date().getFullYear(), 0, 1);
                    break;
                case 'max':
                    startDate = new Date(1970, 0, 1);
                    break;
                default: startDate.setFullYear(endDate.getFullYear() - 1); // Default to 1y
            }
            // Use 'chart' API which supports ranges like '1d', '5d' and intraday intervals
            // But we must translate string ranges to dates (period1) for this library wrapper
            const result = await this.yf.chart(symbol, {
                period1: startDate, // Pass Date object directly
                period2: endDate, // Pass Date object directly
                interval: interval,
            });
            // The chart API returns: { meta, quotes: [ { date, high, low, open, close, volume, ... } ], ... }
            if (result && result.quotes) {
                console.log(`[FinanceService] Chart success, ${result.quotes.length} points`);
                return result.quotes;
            }
            return [];
        }
        catch (error) {
            console.error(`Failed to get chart for ${symbol}:`, error);
            // Fallback: If chart fails, try historical with daily interval? 
            // Often if '1d' chart fails, it's because market is closed or no data. 
            // Let's just return empty array to prevent crashing.
            return [];
        }
    }
}
exports.FinanceService = FinanceService;
