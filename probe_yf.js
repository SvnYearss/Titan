const yf = require('yahoo-finance2');
console.log('Type of yf:', typeof yf);
console.log('Keys of yf:', Object.keys(yf));
console.log('yf.default:', yf.default);

try {
    const instance = new yf.YahooFinance();
    console.log('Successfully created instance via new yf.YahooFinance()');
} catch (e) {
    console.log('Failed new yf.YahooFinance():', e.message);
}

try {
    yf.quote('AAPL').then(() => console.log('yf.quote works')).catch(e => console.log('yf.quote failed:', e.message));
} catch (e) {
    console.log('yf.quote threw immediate:', e.message);
}
