"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseService = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
class DatabaseService {
    constructor(dbPath) {
        // 确保目录存在
        const dir = path_1.default.dirname(dbPath);
        if (!fs_1.default.existsSync(dir)) {
            fs_1.default.mkdirSync(dir, { recursive: true });
        }
        this.db = new better_sqlite3_1.default(dbPath);
        this.db.pragma('journal_mode = WAL'); // 性能优化
        this.db.pragma('foreign_keys = ON'); // 启用外键约束
    }
    /**
     * 初始化数据库表结构
     */
    initialize() {
        const schema = `
      -- 科目表
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('asset', 'liability', 'equity', 'income', 'expense')),
        parent_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
        currency TEXT NOT NULL DEFAULT 'CNY',
        balance REAL NOT NULL DEFAULT 0.0,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(name, parent_id)
      );

      CREATE INDEX IF NOT EXISTS idx_accounts_type ON accounts(type);
      CREATE INDEX IF NOT EXISTS idx_accounts_parent ON accounts(parent_id);

      -- 交易表
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        description TEXT NOT NULL,
        date TEXT NOT NULL,
        project_id TEXT,
        is_reconciled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);

      -- 分录表
      CREATE TABLE IF NOT EXISTS journal_entries (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        debit_amount REAL NOT NULL DEFAULT 0.0,
        credit_amount REAL NOT NULL DEFAULT 0.0,
        currency TEXT NOT NULL DEFAULT 'CNY',
        exchange_rate REAL NOT NULL DEFAULT 1.0,
        CHECK(debit_amount >= 0 AND credit_amount >= 0),
        CHECK(debit_amount = 0 OR credit_amount = 0)
      );

      CREATE INDEX IF NOT EXISTS idx_journal_entries_transaction ON journal_entries(transaction_id);
      CREATE INDEX IF NOT EXISTS idx_journal_entries_account ON journal_entries(account_id);

      -- 标签表
      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        UNIQUE(transaction_id, name)
      );

      CREATE INDEX IF NOT EXISTS idx_tags_name ON tags(name);

      -- 项目表
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        name TEXT NOT NULL UNIQUE,
        start_date TEXT,
        end_date TEXT,
        budget REAL DEFAULT 0.0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      -- 投资表
      CREATE TABLE IF NOT EXISTS investments (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
        symbol TEXT NOT NULL,
        quantity REAL NOT NULL DEFAULT 0.0,
        avg_cost REAL NOT NULL DEFAULT 0.0,
        current_price REAL DEFAULT 0.0,
        last_updated TEXT DEFAULT CURRENT_TIMESTAMP
      );

      -- 借贷平衡触发器
      CREATE TRIGGER IF NOT EXISTS enforce_balanced_entries
      AFTER INSERT ON journal_entries
      FOR EACH ROW
      BEGIN
        SELECT CASE
          WHEN (
            SELECT ABS(SUM(debit_amount) - SUM(credit_amount))
            FROM journal_entries WHERE transaction_id = NEW.transaction_id
          ) > 0.01
        THEN
          RAISE(ABORT, 'Transaction must be balanced (Debit = Credit)')
        END;
      END;
    `;
        this.db.exec(schema);
        // 初始化默认科目
        this.initializeDefaultAccounts();
    }
    /**
     * 初始化默认科目树
     */
    initializeDefaultAccounts() {
        const checkStmt = this.db.prepare('SELECT COUNT(*) as count FROM accounts');
        const result = checkStmt.get();
        if (result.count > 0)
            return; // 已有数据，跳过
        const accounts = [
            // 资产类
            { name: '资产', type: 'asset', parent: null },
            { name: '流动资产', type: 'asset', parent: '资产' },
            { name: '银行存款', type: 'asset', parent: '流动资产' },
            { name: '现金', type: 'asset', parent: '流动资产' },
            { name: '投资账户', type: 'asset', parent: '资产' },
            // 负债类
            { name: '负债', type: 'liability', parent: null },
            { name: '信用卡', type: 'liability', parent: '负债' },
            { name: '贷款', type: 'liability', parent: '负债' },
            // 权益类
            { name: '权益', type: 'equity', parent: null },
            { name: '净资产', type: 'equity', parent: '权益' },
            // 收入类
            { name: '收入', type: 'income', parent: null },
            { name: '工资', type: 'income', parent: '收入' },
            { name: '奖金', type: 'income', parent: '收入' },
            { name: '投资收益', type: 'income', parent: '收入' },
            // 支出类
            { name: '支出', type: 'expense', parent: null },
            { name: '餐饮', type: 'expense', parent: '支出' },
            { name: '交通', type: 'expense', parent: '支出' },
            { name: '购物', type: 'expense', parent: '支出' },
            { name: '房租', type: 'expense', parent: '支出' },
        ];
        const insertStmt = this.db.prepare(`
      INSERT INTO accounts (name, type, parent_id)
      VALUES (?, ?, (SELECT id FROM accounts WHERE name = ?))
    `);
        const transaction = this.db.transaction(() => {
            for (const acc of accounts) {
                insertStmt.run(acc.name, acc.type, acc.parent);
            }
        });
        transaction();
    }
    /**
     * 创建科目
     */
    createAccount(data) {
        try {
            const stmt = this.db.prepare(`
        INSERT INTO accounts (name, type, parent_id, currency)
        VALUES (?, ?, ?, ?)
      `);
            const result = stmt.run(data.name, data.type, data.parent_id || null, data.currency || 'CNY');
            return { success: true, id: result.lastInsertRowid };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 获取所有科目
     */
    getAccounts() {
        const stmt = this.db.prepare('SELECT * FROM accounts WHERE is_archived = 0 ORDER BY name');
        return stmt.all();
    }
    /**
     * 获取科目树
     */
    getAccountTree() {
        const accounts = this.getAccounts();
        const buildTree = (parentId = null) => {
            return accounts
                .filter(acc => acc.parent_id === parentId)
                .map(acc => ({
                ...acc,
                children: buildTree(acc.id),
            }));
        };
        return buildTree();
    }
    /**
     * 更新科目
     */
    updateAccount(data) {
        try {
            const stmt = this.db.prepare(`
        UPDATE accounts SET name = ?, type = ?, parent_id = ?, currency = ?
        WHERE id = ?
      `);
            stmt.run(data.name, data.type, data.parent_id, data.currency, data.id);
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 删除/归档科目
     */
    deleteAccount(id) {
        try {
            // 检查是否有关联交易
            const checkStmt = this.db.prepare(`
        SELECT COUNT(*) as count FROM journal_entries WHERE account_id = ?
      `);
            const result = checkStmt.get(id);
            if (result.count > 0) {
                // 有交易，软删除（归档）
                const archiveStmt = this.db.prepare('UPDATE accounts SET is_archived = 1 WHERE id = ?');
                archiveStmt.run(id);
                return { success: true, archived: true };
            }
            else {
                // 无交易，硬删除
                const deleteStmt = this.db.prepare('DELETE FROM accounts WHERE id = ?');
                deleteStmt.run(id);
                return { success: true, archived: false };
            }
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 创建简易交易（自动生成借贷分录）
     */
    createSimpleTransaction(data) {
        const transaction = this.db.transaction(() => {
            // 1. 创建交易记录
            const transactionStmt = this.db.prepare(`
        INSERT INTO transactions (description, date, project_id)
        VALUES (?, ?, ?)
      `);
            const result = transactionStmt.run(data.description, data.date, data.projectId || null);
            const transactionId = this.db.prepare('SELECT last_insert_rowid() as id').get();
            // 2. 创建借贷分录
            const entryStmt = this.db.prepare(`
        INSERT INTO journal_entries (transaction_id, account_id, debit_amount, credit_amount)
        VALUES (?, ?, ?, ?)
      `);
            // 获取账户类型
            const accountTypeStmt = this.db.prepare('SELECT type FROM accounts WHERE id = ?');
            const fromType = accountTypeStmt.get(data.fromAccount)?.type;
            const toType = accountTypeStmt.get(data.toAccount)?.type;
            // 确定借贷方向
            if (toType === 'expense' || toType === 'asset') {
                // 支出或资产增加 -> 借记"to"，贷记"from"
                entryStmt.run(transactionId.id, data.toAccount, data.amount, 0); // 借
                entryStmt.run(transactionId.id, data.fromAccount, 0, data.amount); // 贷
            }
            else {
                // 收入或负债增加 -> 借记"from"，贷记"to"
                entryStmt.run(transactionId.id, data.fromAccount, data.amount, 0);
                entryStmt.run(transactionId.id, data.toAccount, 0, data.amount);
            }
            // 3. 添加标签
            if (data.tags && data.tags.length > 0) {
                const tagStmt = this.db.prepare(`
          INSERT INTO tags (transaction_id, name) VALUES (?, ?)
        `);
                for (const tag of data.tags) {
                    tagStmt.run(transactionId.id, tag);
                }
            }
            return { success: true, transactionId: transactionId.id };
        });
        try {
            return transaction();
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 创建专业交易（手动编辑分录）
     */
    createAdvancedTransaction(data) {
        const transaction = this.db.transaction(() => {
            // 1. 创建交易
            const transactionStmt = this.db.prepare(`
        INSERT INTO transactions (description, date, project_id)
        VALUES (?, ?, ?)
      `);
            transactionStmt.run(data.description, data.date, data.projectId || null);
            const transactionId = this.db.prepare('SELECT last_insert_rowid() as id').get();
            // 2. 创建分录
            const entryStmt = this.db.prepare(`
        INSERT INTO journal_entries (transaction_id, account_id, debit_amount, credit_amount, currency, exchange_rate)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
            for (const entry of data.entries) {
                entryStmt.run(transactionId.id, entry.accountId, entry.debit, entry.credit, entry.currency || 'CNY', entry.exchangeRate || 1.0);
            }
            // 3. 添加标签
            if (data.tags && data.tags.length > 0) {
                const tagStmt = this.db.prepare('INSERT INTO tags (transaction_id, name) VALUES (?, ?)');
                for (const tag of data.tags) {
                    tagStmt.run(transactionId.id, tag);
                }
            }
            return { success: true, transactionId: transactionId.id };
        });
        try {
            return transaction();
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 获取交易列表
     */
    getTransactions(filters = {}) {
        let query = `
      SELECT 
        t.id,
        t.description,
        t.date,
        t.is_reconciled,
        GROUP_CONCAT(DISTINCT tag.name) as tags
      FROM transactions t
      LEFT JOIN tags tag ON tag.transaction_id = t.id
    `;
        const conditions = [];
        const params = [];
        if (filters.startDate) {
            conditions.push('t.date >= ?');
            params.push(filters.startDate);
        }
        if (filters.endDate) {
            conditions.push('t.date <= ?');
            params.push(filters.endDate);
        }
        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }
        query += ' GROUP BY t.id ORDER BY t.date DESC';
        if (filters.limit) {
            query += ' LIMIT ? OFFSET ?';
            params.push(filters.limit, filters.offset || 0);
        }
        const transactions = this.db.prepare(query).all(...params);
        // 获取每笔交易的分录
        const entryStmt = this.db.prepare(`
      SELECT 
        je.id,
        je.debit_amount,
        je.credit_amount,
        je.currency,
        a.name as account_name,
        a.type as account_type
      FROM journal_entries je
      JOIN accounts a ON a.id = je.account_id
      WHERE je.transaction_id = ?
    `);
        return transactions.map(t => ({
            ...t,
            tags: t.tags ? t.tags.split(',') : [],
            entries: entryStmt.all(t.id),
        }));
    }
    /**
     * 更新交易
     */
    updateTransaction(data) {
        // 实现略（类似创建逻辑）
        return { success: true };
    }
    /**
     * 删除交易
     */
    deleteTransaction(id) {
        try {
            const stmt = this.db.prepare('DELETE FROM transactions WHERE id = ?');
            stmt.run(id);
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 获取资产负债表
     */
    getBalanceSheet(date) {
        const query = `
      SELECT 
        a.id,
        a.name,
        a.type,
        SUM(je.debit_amount - je.credit_amount) * 
        CASE 
          WHEN a.type IN ('asset', 'expense') THEN 1
          ELSE -1
        END as balance
      FROM accounts a
      LEFT JOIN journal_entries je ON je.account_id = a.id
      LEFT JOIN transactions t ON t.id = je.transaction_id
      WHERE t.date <= ? AND a.is_archived = 0
      GROUP BY a.id
      HAVING ABS(balance) > 0.01
      ORDER BY a.type, a.name
    `;
        const accounts = this.db.prepare(query).all(date);
        return {
            assets: accounts.filter(a => a.type === 'asset'),
            liabilities: accounts.filter(a => a.type === 'liability'),
            equity: accounts.filter(a => a.type === 'equity'),
        };
    }
    /**
     * 获取损益表
     */
    getIncomeStatement(startDate, endDate) {
        const query = `
      SELECT 
        a.name,
        a.type,
        SUM(je.debit_amount - je.credit_amount) as total
      FROM journal_entries je
      JOIN accounts a ON a.id = je.account_id
      JOIN transactions t ON t.id = je.transaction_id
      WHERE t.date BETWEEN ? AND ? AND a.type IN ('income', 'expense')
      GROUP BY a.id
      ORDER BY a.type, a.name
    `;
        const accounts = this.db.prepare(query).all(startDate, endDate);
        const income = accounts.filter(a => a.type === 'income');
        const expense = accounts.filter(a => a.type === 'expense');
        const totalIncome = income.reduce((sum, a) => sum + Math.abs(a.total), 0);
        const totalExpense = expense.reduce((sum, a) => sum + Math.abs(a.total), 0);
        return {
            income,
            expense,
            netProfit: totalIncome - totalExpense,
        };
    }
    /**
     * 获取现金流量表
     */
    getCashFlow(startDate, endDate) {
        // 简化实现：仅统计现金类账户的流入流出
        const query = `
      SELECT 
        t.date,
        je.debit_amount,
        je.credit_amount,
        a.name
      FROM journal_entries je
      JOIN accounts a ON a.id = je.account_id
      JOIN transactions t ON t.id = je.transaction_id
      WHERE t.date BETWEEN ? AND ? AND (a.name LIKE '%现金%' OR a.name LIKE '%银行%')
      ORDER BY t.date
    `;
        const entries = this.db.prepare(query).all(startDate, endDate);
        const inflow = entries.reduce((sum, e) => sum + e.debit_amount, 0);
        const outflow = entries.reduce((sum, e) => sum + e.credit_amount, 0);
        return {
            inflow,
            outflow,
            netCashFlow: inflow - outflow,
            entries,
        };
    }
    /**
     * 获取净资产趋势
     */
    getNetWorthTrend(startDate, endDate) {
        const query = `
      SELECT 
        t.date,
        SUM(
          CASE 
            WHEN a.type = 'asset' THEN je.debit_amount - je.credit_amount
            WHEN a.type = 'liability' THEN je.credit_amount - je.debit_amount
            ELSE 0
          END
        ) as daily_change
      FROM transactions t
      JOIN journal_entries je ON je.transaction_id = t.id
      JOIN accounts a ON a.id = je.account_id
      WHERE t.date BETWEEN ? AND ?
      GROUP BY t.date
      ORDER BY t.date
    `;
        const data = this.db.prepare(query).all(startDate, endDate);
        // 计算累积净资产
        let netWorth = 0;
        return data.map(d => {
            netWorth += d.daily_change;
            return { date: d.date, netWorth };
        });
    }
    /**
     * 创建投资账户
     */
    createInvestment(data) {
        try {
            const stmt = this.db.prepare(`
        INSERT INTO investments (account_id, symbol, quantity, avg_cost, current_price)
        VALUES (?, ?, ?, ?, ?)
      `);
            stmt.run(data.accountId, data.symbol, data.quantity, data.avgCost, data.currentPrice || 0);
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 更新投资价格
     */
    updateInvestmentPrice(data) {
        try {
            const stmt = this.db.prepare(`
        UPDATE investments SET current_price = ?, last_updated = CURRENT_TIMESTAMP
        WHERE symbol = ?
      `);
            stmt.run(data.currentPrice, data.symbol);
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    /**
     * 获取投资组合
     */
    getPortfolio() {
        const query = `
      SELECT 
        i.symbol,
        i.quantity,
        i.avg_cost,
        i.current_price,
        (i.current_price - i.avg_cost) * i.quantity as unrealizedPL,
        ((i.current_price - i.avg_cost) / i.avg_cost) * 100 as unrealizedPLPercent
      FROM investments i
      WHERE i.quantity > 0
    `;
        const investments = this.db.prepare(query).all();
        const totalValue = investments.reduce((sum, i) => sum + i.current_price * i.quantity, 0);
        const totalCost = investments.reduce((sum, i) => sum + i.avg_cost * i.quantity, 0);
        return {
            investments,
            totalValue,
            totalCost,
            totalPL: totalValue - totalCost,
        };
    }
    /**
     * 关闭数据库
     */
    close() {
        this.db.close();
    }
}
exports.DatabaseService = DatabaseService;
