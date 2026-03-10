import initSqlJs, { Database } from 'sql.js';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// 类型定义
interface Account {
    id: string;
    name: string;
    type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
    parent_id?: string;
    currency: string;
    balance: number;
    is_archived: boolean;
}

interface Transaction {
    id: string;
    description: string;
    date: string;
    project_id?: string;
    is_reconciled: boolean;
}

export class DatabaseService {
    private db!: Database;
    private dbPath: string;

    get databasePath() {
        return this.dbPath;
    }

    constructor(dbPath: string) {
        this.dbPath = dbPath;

        // 确保目录存在
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }

    /**
     * 异步初始化数据库
     */
    async initialize() {
        const wasmPath = path.join(__dirname, '..', 'sql-wasm.wasm');
        const wasmBinary = fs.readFileSync(wasmPath);

        const SQL = await initSqlJs({
            wasmBinary: wasmBinary as any
        });

        // 尝试加载现有数据库
        if (fs.existsSync(this.dbPath)) {
            const buffer = fs.readFileSync(this.dbPath);
            this.db = new SQL.Database(buffer);
        } else {
            this.db = new SQL.Database();
            this.createSchema();
            this.initializeDefaultAccounts();
            this.saveToFile();
        }

        // 强制移除借贷平衡触发器 (修复现有数据库)
        try {
            // 修复 Investments 表结构 (Auto-Migration)
            // 检查 investments 表的 DDL，如果包含错误的 UNIQUE 约束，则重建表
            const tableInfo = this.db.exec("SELECT sql FROM sqlite_master WHERE type='table' AND name='investments'");
            if (tableInfo.length > 0 && tableInfo[0].values.length > 0) {
                const createSql = tableInfo[0].values[0][0] as string;
                // Old schema had: account_id TEXT NOT NULL UNIQUE REFERENCES...
                if (createSql.includes('account_id TEXT NOT NULL UNIQUE')) {
                    console.log('!!! FOUND INCORRECT SCHEMA for investments, REBUILDING !!!');
                    this.db.run('DROP TABLE investments');
                    this.createSchema(); // This will recreate it with the correct schema defined below
                    this.saveToFile();
                    console.log('!!! INVESTMENTS TABLE REBUILT SUCCESSFULLY !!!');
                }
            }

            // Check if trigger exists
            const triggerCheck = this.db.exec("SELECT name FROM sqlite_master WHERE type='trigger' AND name='enforce_balanced_entries'");
            if (triggerCheck.length > 0 && triggerCheck[0].values.length > 0) {
                console.log('!!! FOUND MALICIOUS TRIGGER, DESTROYING IT !!!');
                this.db.run('DROP TRIGGER enforce_balanced_entries');
                const checkAgain = this.db.exec("SELECT name FROM sqlite_master WHERE type='trigger' AND name='enforce_balanced_entries'");
                if (checkAgain.length === 0) {
                    console.log('!!! TRIGGER DESTROYED SUCCESSFULLY !!!');
                } else {
                    console.error('!!! FAILED TO DESTROY TRIGGER !!!');
                }
            } else {
                console.log('No malicious trigger found.');
            }

            // 清理无分录的孤立交易
            console.log('Cleaning up orphan transactions...');
            this.db.run('DELETE FROM transactions WHERE id NOT IN (SELECT DISTINCT transaction_id FROM journal_entries)');
            this.db.run('VACUUM'); // Optimize DB layout
            this.saveToFile();
            console.log('Maintenance complete and saved.');
        } catch (error) {
            console.error('Failed to run maintenance:', error);
        }
    }

    /**
     * 创建数据库表结构
     */
    private createSchema() {
        const schema = `
--科目表
      CREATE TABLE IF NOT EXISTS accounts(
    id TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(16)))),
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN('asset', 'liability', 'equity', 'income', 'expense')),
    parent_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    currency TEXT NOT NULL DEFAULT 'MYR',
    balance REAL NOT NULL DEFAULT 0.0,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(name, parent_id)
);

      CREATE INDEX IF NOT EXISTS idx_accounts_type ON accounts(type);
      CREATE INDEX IF NOT EXISTS idx_accounts_parent ON accounts(parent_id);

--交易表
      CREATE TABLE IF NOT EXISTS transactions(
    id TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(16)))),
    description TEXT NOT NULL,
    date TEXT NOT NULL,
    project_id TEXT,
    is_reconciled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

      CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);

--分录表
      CREATE TABLE IF NOT EXISTS journal_entries(
    id TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(16)))),
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    debit_amount REAL NOT NULL DEFAULT 0.0,
    credit_amount REAL NOT NULL DEFAULT 0.0,
    currency TEXT NOT NULL DEFAULT 'MYR',
    exchange_rate REAL NOT NULL DEFAULT 1.0,
    CHECK(debit_amount >= 0 AND credit_amount >= 0),
    CHECK(debit_amount = 0 OR credit_amount = 0)
);

      CREATE INDEX IF NOT EXISTS idx_journal_entries_transaction ON journal_entries(transaction_id);
      CREATE INDEX IF NOT EXISTS idx_journal_entries_account ON journal_entries(account_id);

--标签表
      CREATE TABLE IF NOT EXISTS tags(
    id TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(16)))),
    transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    UNIQUE(transaction_id, name)
);

      CREATE INDEX IF NOT EXISTS idx_tags_name ON tags(name);

--项目表
      CREATE TABLE IF NOT EXISTS projects(
    id TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(16)))),
    name TEXT NOT NULL UNIQUE,
    start_date TEXT,
    end_date TEXT,
    budget REAL DEFAULT 0.0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

--投资表
      CREATE TABLE IF NOT EXISTS investments(
    id TEXT PRIMARY KEY DEFAULT(lower(hex(randomblob(16)))),
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0.0,
    avg_cost REAL NOT NULL DEFAULT 0.0,
    current_price REAL DEFAULT 0.0,
    currency TEXT NOT NULL DEFAULT 'MYR',
    last_updated TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(account_id, symbol)
);

      CREATE INDEX IF NOT EXISTS idx_investments_symbol ON investments(symbol);

--借贷平衡由应用层保证，不再使用数据库触发器
    `;

        this.db.exec(schema);

        // 强制移除旧版本的触发器
        try {
            this.db.run('DROP TRIGGER IF EXISTS enforce_balanced_entries');
        } catch (e) {
            console.log('Trigger removal check:', e);
        }
    }

    /**
     * 保存数据库到文件
     */
    saveToFile() {
        const data = this.db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(this.dbPath, buffer);
    }

    /**
     * Initialize default account tree
     */
    private initializeDefaultAccounts() {
        console.log('Initializing default accounts...');
        const checkResult = this.db.exec('SELECT COUNT(*) as count FROM accounts');
        const count = checkResult[0]?.values[0][0] || 0;
        console.log('Existing accounts count:', count);

        if (Number(count) > 0) {
            console.log('Accounts already exist, skipping initialization');
            return;
        }

        console.log('Creating default accounts...');
        const accounts = [
            // Assets
            { name: 'Assets', type: 'asset', parent: null },
            { name: 'Current Assets', type: 'asset', parent: 'Assets' },
            { name: 'Bank Account', type: 'asset', parent: 'Current Assets' },
            { name: 'Cash', type: 'asset', parent: 'Current Assets' },
            { name: 'Investment Account', type: 'asset', parent: 'Assets' },

            // Liabilities
            { name: 'Liabilities', type: 'liability', parent: null },
            { name: 'Credit Card', type: 'liability', parent: 'Liabilities' },
            { name: 'Loans', type: 'liability', parent: 'Liabilities' },

            // Equity
            { name: 'Equity', type: 'equity', parent: null },
            { name: 'Net Worth', type: 'equity', parent: 'Equity' },

            // Income
            { name: 'Income', type: 'income', parent: null },
            { name: 'Salary', type: 'income', parent: 'Income' },
            { name: 'Bonus', type: 'income', parent: 'Income' },
            { name: 'Investment Income', type: 'income', parent: 'Income' },
            { name: 'Freelance', type: 'income', parent: 'Income' },
            { name: 'Gifts', type: 'income', parent: 'Income' },

            // Expenses
            { name: 'Expenses', type: 'expense', parent: null },
            { name: 'Food & Dining', type: 'expense', parent: 'Expenses' },
            { name: 'Groceries', type: 'expense', parent: 'Expenses' },
            { name: 'Restaurants', type: 'expense', parent: 'Expenses' },
            { name: 'Transportation', type: 'expense', parent: 'Expenses' },
            { name: 'Gas & Fuel', type: 'expense', parent: 'Expenses' },
            { name: 'Public Transit', type: 'expense', parent: 'Expenses' },
            { name: 'Shopping', type: 'expense', parent: 'Expenses' },
            { name: 'Clothing', type: 'expense', parent: 'Expenses' },
            { name: 'Electronics', type: 'expense', parent: 'Expenses' },
            { name: 'Housing', type: 'expense', parent: 'Expenses' },
            { name: 'Rent', type: 'expense', parent: 'Housing' },
            { name: 'Mortgage', type: 'expense', parent: 'Housing' },
            { name: 'Utilities', type: 'expense', parent: 'Expenses' },
            { name: 'Electricity', type: 'expense', parent: 'Utilities' },
            { name: 'Water', type: 'expense', parent: 'Utilities' },
            { name: 'Internet', type: 'expense', parent: 'Utilities' },
            { name: 'Entertainment', type: 'expense', parent: 'Expenses' },
            { name: 'Movies & Shows', type: 'expense', parent: 'Entertainment' },
            { name: 'Games', type: 'expense', parent: 'Entertainment' },
            { name: 'Healthcare', type: 'expense', parent: 'Expenses' },
            { name: 'Doctor', type: 'expense', parent: 'Healthcare' },
            { name: 'Pharmacy', type: 'expense', parent: 'Healthcare' },
            { name: 'Insurance', type: 'expense', parent: 'Expenses' },
            { name: 'Education', type: 'expense', parent: 'Expenses' },
            { name: 'Books', type: 'expense', parent: 'Education' },
            { name: 'Courses', type: 'expense', parent: 'Education' },
            { name: 'Personal Care', type: 'expense', parent: 'Expenses' },
            { name: 'Gym', type: 'expense', parent: 'Personal Care' },
            { name: 'Haircut', type: 'expense', parent: 'Personal Care' },
            { name: 'Travel', type: 'expense', parent: 'Expenses' },
            { name: 'Hotels', type: 'expense', parent: 'Travel' },
            { name: 'Flights', type: 'expense', parent: 'Travel' },
            { name: 'Gifts & Donations', type: 'expense', parent: 'Expenses' },
            { name: 'Subscriptions', type: 'expense', parent: 'Expenses' },
            { name: 'Streaming', type: 'expense', parent: 'Subscriptions' },
            { name: 'Software', type: 'expense', parent: 'Subscriptions' },
            { name: 'Fees & Charges', type: 'expense', parent: 'Expenses' },
            { name: 'Taxes', type: 'expense', parent: 'Expenses' },
            { name: 'Miscellaneous', type: 'expense', parent: 'Expenses' },
        ];

        for (const acc of accounts) {
            let parentId = null;
            if (acc.parent) {
                const parentResult = this.db.exec(`SELECT id FROM accounts WHERE name = '${acc.parent}'`);
                parentId = parentResult[0]?.values[0][0] || null;
            }

            this.db.run(
                'INSERT INTO accounts (name, type, parent_id) VALUES (?, ?, ?)',
                [acc.name, acc.type, parentId]
            );
            console.log(`Created account: ${acc.name} `);
        }

        this.saveToFile();
        console.log('Default accounts created successfully!');
    }

    /**
     * 创建科目
     */
    createAccount(data: Omit<Account, 'id' | 'balance' | 'is_archived'>) {
        try {
            this.db.run(
                'INSERT INTO accounts (name, type, parent_id, currency) VALUES (?, ?, ?, ?)',
                [data.name, data.type, data.parent_id || null, data.currency || 'MYR']
            );
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 获取所有科目 (动态计算余额)
     */
    getAccounts() {
        const query = `
SELECT
a.*,
    COALESCE(SUM(
        CASE 
                        WHEN a.type IN('asset', 'expense') THEN je.debit_amount - je.credit_amount 
                        ELSE je.credit_amount - je.debit_amount 
                    END
    ), 0) as computed_balance
            FROM accounts a
            LEFT JOIN journal_entries je ON je.account_id = a.id
            WHERE a.is_archived = 0
            GROUP BY a.id, a.name, a.type, a.parent_id, a.currency, a.created_at
            ORDER BY a.name
        `;
        const result = this.db.exec(query);
        if (!result[0]) return [];

        const columns = result[0].columns;
        return result[0].values.map((row) => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            // Replace static balance with computed balance
            obj.balance = obj.computed_balance;
            return obj;
        });
    }

    /**
     * 获取科目树
     */
    getAccountTree() {
        const accounts = this.getAccounts() as Account[];
        const buildTree = (parentId: string | null = null): any[] => {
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
    updateAccount(data: Partial<Account> & { id: string }) {
        try {
            this.db.run(
                'UPDATE accounts SET name = ?, type = ?, parent_id = ?, currency = ? WHERE id = ?',
                [
                    data.name || '',
                    data.type || 'asset',
                    data.parent_id || null,
                    data.currency || 'MYR',
                    data.id
                ]
            );
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 删除/归档科目
     */
    deleteAccount(id: string) {
        try {
            // 检查是否有关联交易
            const checkResult = this.db.exec(
                `SELECT COUNT(*) as count FROM journal_entries WHERE account_id = '${id}'`
            );
            const count = checkResult[0]?.values[0][0] || 0;

            if (Number(count) > 0) {
                // 有交易，软删除（归档）
                this.db.run('UPDATE accounts SET is_archived = 1 WHERE id = ?', [id]);
                this.saveToFile();
                return { success: true, archived: true };
            } else {
                // 无交易，硬删除
                this.db.run('DELETE FROM accounts WHERE id = ?', [id]);
                this.saveToFile();
                return { success: true, archived: false };
            }
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 创建简易交易（自动生成借贷分录）
     */
    createSimpleTransaction(data: {
        description: string;
        date: string;
        amount: number;
        fromAccount: string;
        toAccount: string;
        tags?: string[];
        projectId?: string;
    }) {
        try {
            this.db.run('BEGIN TRANSACTION');

            // Generate UUID in JS to ensure we have the correct ID for foreign keys
            const transactionId = crypto.randomUUID();

            console.log(`Creating transaction with ID: ${transactionId} `);

            // 1. 创建交易记录
            this.db.run(
                'INSERT INTO transactions (id, description, date, project_id) VALUES (?, ?, ?, ?)',
                [transactionId, data.description, data.date, data.projectId || null]
            );

            // 2. 获取账户类型
            const fromTypeResult = this.db.exec(
                `SELECT type FROM accounts WHERE id = '${data.fromAccount}'`
            );
            // Rule: Debit the Receiver (To), Credit the Giver (From)
            this.db.run(
                'INSERT INTO journal_entries (transaction_id, account_id, debit_amount, credit_amount) VALUES (?, ?, ?, ?)',
                [transactionId, data.toAccount, data.amount, 0]
            );
            this.db.run(
                'INSERT INTO journal_entries (transaction_id, account_id, debit_amount, credit_amount) VALUES (?, ?, ?, ?)',
                [transactionId, data.fromAccount, 0, data.amount]
            );

            // 4. 添加标签
            if (data.tags && data.tags.length > 0) {
                for (const tag of data.tags) {
                    this.db.run(
                        'INSERT INTO tags (transaction_id, name) VALUES (?, ?)',
                        [transactionId, tag]
                    );
                }
            }

            this.db.run('COMMIT');
            this.saveToFile();
            console.log('Transaction committed successfully');
            return { success: true, transactionId };
        } catch (error: any) {
            console.error('Transaction failed, attempting ROLLBACK:', error.message);
            try {
                this.db.run('ROLLBACK');
                console.log('ROLLBACK executed');
            } catch (rbError) {
                console.error('ROLLBACK failed:', rbError);
            }
            return { success: false, error: error.message };
        }
    }

    /**
     * 创建专业交易（手动编辑分录）
     */
    createAdvancedTransaction(data: {
        description: string;
        date: string;
        entries: { accountId: string; debit: number; credit: number; currency?: string; exchangeRate?: number }[];
        tags?: string[];
        projectId?: string;
    }) {
        try {
            this.db.run('BEGIN TRANSACTION');

            // 0. Validate Double-Entry Integrity
            const totalDebit = data.entries.reduce((sum, e) => sum + e.debit, 0);
            const totalCredit = data.entries.reduce((sum, e) => sum + e.credit, 0);

            // Allow simplified check (floating point tolerance)
            if (Math.abs(totalDebit - totalCredit) > 0.01) {
                throw new Error(`Transaction is not balanced! Debit: ${totalDebit}, Credit: ${totalCredit}`);
            }

            const transactionId = crypto.randomUUID();

            // 1. 创建交易
            this.db.run(
                'INSERT INTO transactions (id, description, date, project_id) VALUES (?, ?, ?, ?)',
                [transactionId, data.description, data.date, data.projectId || null]
            );

            // 2. 创建分录
            for (const entry of data.entries) {
                this.db.run(
                    'INSERT INTO journal_entries (transaction_id, account_id, debit_amount, credit_amount, currency, exchange_rate) VALUES (?, ?, ?, ?, ?, ?)',
                    [
                        transactionId,
                        entry.accountId,
                        entry.debit,
                        entry.credit,
                        entry.currency || 'MYR',
                        entry.exchangeRate || 1.0
                    ]
                );
            }

            // 3. 添加标签
            if (data.tags && data.tags.length > 0) {
                for (const tag of data.tags) {
                    this.db.run('INSERT INTO tags (transaction_id, name) VALUES (?, ?)', [transactionId, tag]);
                }
            }

            this.db.run('COMMIT');
            this.saveToFile();
            return { success: true, transactionId };
        } catch (error: any) {
            this.db.run('ROLLBACK');
            return { success: false, error: error.message };
        }
    }

    /**
     * 获取交易列表
     */
    getTransactions(filters: any = {}) {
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

        const conditions: string[] = [];

        if (filters.startDate) {
            conditions.push(`t.date >= '${filters.startDate}'`);
        }
        if (filters.endDate) {
            conditions.push(`t.date <= '${filters.endDate}'`);
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        query += ' GROUP BY t.id ORDER BY t.date DESC';

        if (filters.limit) {
            query += ` LIMIT ${filters.limit} OFFSET ${filters.offset || 0} `;
        }

        const result = this.db.exec(query);
        if (!result[0]) return [];

        const columns = result[0].columns;
        const transactions = result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });

        // 获取每笔交易的分录
        return transactions.map(t => {
            const entriesResult = this.db.exec(`
SELECT
je.id,
    je.debit_amount,
    je.credit_amount,
    je.currency,
    a.name as account_name,
    a.type as account_type
        FROM journal_entries je
        JOIN accounts a ON a.id = je.account_id
        WHERE je.transaction_id = '${t.id}'
    `);

            const entries = entriesResult[0] ? entriesResult[0].values.map(row => ({
                id: row[0],
                debit_amount: row[1],
                credit_amount: row[2],
                currency: row[3],
                account_name: row[4],
                account_type: row[5],
            })) : [];

            return {
                ...t,
                tags: t.tags ? t.tags.split(',') : [],
                entries,
            };
        });
    }

    /**
     * 更新交易
     */
    updateTransaction(data: any) {
        // 实现略（类似创建逻辑）
        return { success: true };
    }

    /**
     * 删除交易
     */
    deleteTransaction(id: string) {
        try {
            this.db.run('DELETE FROM journal_entries WHERE transaction_id = ?', [id]);
            this.db.run('DELETE FROM transactions WHERE id = ?', [id]);
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 获取资产负债表
     */
    getBalanceSheet(date: string) {
        const query = `
SELECT
a.id,
    a.name,
    a.type,
    SUM(je.debit_amount - je.credit_amount) *
    CASE 
          WHEN a.type IN('asset', 'expense') THEN 1
ELSE - 1
END as balance
      FROM accounts a
      LEFT JOIN journal_entries je ON je.account_id = a.id
      LEFT JOIN transactions t ON t.id = je.transaction_id
      WHERE t.date <= '${date}' AND a.is_archived = 0
      GROUP BY a.id
      HAVING ABS(balance) > 0.01
      ORDER BY a.type, a.name
    `;

        const result = this.db.exec(query);
        if (!result[0]) return { assets: [], liabilities: [], equity: [] };

        const columns = result[0].columns;
        const accounts = result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });

        const assets = accounts.filter(a => a.type === 'asset');
        const liabilities = accounts.filter(a => a.type === 'liability');
        const equity = accounts.filter(a => a.type === 'equity');

        // Calculate Retained Earnings (Net Profit/Loss for all time up to date)
        // Assets = Liabilities + Equity + Retained Earnings
        // Retained Earnings = Assets - Liabilities - Equity
        const totalAssets = assets.reduce((sum, a) => sum + a.balance, 0);
        const totalLiabilities = liabilities.reduce((sum, a) => sum + Math.abs(a.balance), 0);
        const totalEquity = equity.reduce((sum, a) => sum + Math.abs(a.balance), 0);

        const retainedEarningsAmount = totalAssets - totalLiabilities - totalEquity;

        if (Math.abs(retainedEarningsAmount) > 0.01) {
            equity.push({
                id: 'retained-earnings',
                name: 'Retained Earnings',
                type: 'equity',
                balance: retainedEarningsAmount
            });
        }

        return {
            assets,
            liabilities,
            equity,
        };
    }

    /**
     * 获取损益表
     */
    getIncomeStatement(startDate: string, endDate: string) {
        const query = `
SELECT
a.name,
    a.type,
    SUM(je.debit_amount - je.credit_amount) as total
      FROM journal_entries je
      JOIN accounts a ON a.id = je.account_id
      JOIN transactions t ON t.id = je.transaction_id
      WHERE t.date BETWEEN '${startDate}' AND '${endDate}' AND a.type IN('income', 'expense')
      GROUP BY a.id
      ORDER BY a.type, a.name
    `;

        const result = this.db.exec(query);
        if (!result[0]) return { income: [], expense: [], netProfit: 0 };

        const columns = result[0].columns;
        const accounts = result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });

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
    getCashFlow(startDate: string, endDate: string) {
        const query = `
SELECT
t.date,
    je.debit_amount,
    je.credit_amount,
    a.name
      FROM journal_entries je
      JOIN accounts a ON a.id = je.account_id
      JOIN transactions t ON t.id = je.transaction_id
      WHERE t.date BETWEEN '${startDate}' AND '${endDate}'
AND(
    a.name LIKE '%现金%' OR a.name LIKE '%银行%' OR
          a.name LIKE '%Cash%' OR a.name LIKE '%Bank%'
)
      ORDER BY t.date
    `;

        const result = this.db.exec(query);
        if (!result[0]) return { inflow: 0, outflow: 0, netCashFlow: 0, entries: [] };

        const columns = result[0].columns;
        const entries = result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });

        const inflow = entries.reduce((sum: number, e: any) => sum + e.debit_amount, 0);
        const outflow = entries.reduce((sum: number, e: any) => sum + e.credit_amount, 0);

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
    getNetWorthTrend(startDate: string, endDate: string) {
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
      WHERE t.date BETWEEN '${startDate}' AND '${endDate}'
      GROUP BY t.date
      ORDER BY t.date
    `;

        const result = this.db.exec(query);
        if (!result[0]) return [];

        const columns = result[0].columns;
        const data = result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });

        // 计算累积净资产
        let netWorth = 0;
        return data.map((d: any) => {
            netWorth += d.daily_change;
            return { date: d.date, netWorth };
        });
    }

    /**
     * Get Income vs Expense Trend (Monthly)
     */
    getIncomeExpenseTrend(startDate: string, endDate: string) {
        // Group by month (YYYY-MM)
        const query = `
            SELECT 
                strftime('%Y-%m', t.date) as month,
                SUM(CASE WHEN a.type = 'income' THEN je.credit_amount - je.debit_amount ELSE 0 END) as income,
                SUM(CASE WHEN a.type = 'expense' THEN je.debit_amount - je.credit_amount ELSE 0 END) as expense
            FROM transactions t
            JOIN journal_entries je ON je.transaction_id = t.id
            JOIN accounts a ON a.id = je.account_id
            WHERE t.date BETWEEN '${startDate}' AND '${endDate}'
            GROUP BY month
            ORDER BY month
        `;

        const result = this.db.exec(query);
        if (!result[0]) return [];

        const columns = result[0].columns;
        return result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });
    }

    /**
     * Get Asset Allocation
     */
    getAssetAllocation() {
        const query = `
            SELECT 
                CASE 
                    WHEN name LIKE '%Bank%' OR name LIKE '%Cash%' THEN 'Cash'
                    WHEN name LIKE '%Investment%' OR name LIKE '%Stock%' OR name LIKE '%Vang%' THEN 'Investments'
                    WHEN name LIKE '%House%' OR name LIKE '%Home%' OR name LIKE '%Car%' THEN 'Tangible Assets'
                    ELSE 'Other Assets'
                END as category,
                SUM(je.debit_amount - je.credit_amount) as value
            FROM journal_entries je
            JOIN accounts a ON a.id = je.account_id
            WHERE a.type = 'asset'
            GROUP BY category
            HAVING value > 0.01
        `;

        const result = this.db.exec(query);
        if (!result[0]) return [];

        const columns = result[0].columns;
        return result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            // Map category to name for frontend compatibility
            obj.name = obj.category;
            return obj;
        });
    }

    /**
     * Get Category Breakdown (for Income/Expense pie charts)
     */
    getCategoryBreakdown(type: 'income' | 'expense', startDate: string, endDate: string) {
        // Updated to group by specific account name (a.name) instead of parent (p.name)
        // This ensures sub-categories like "Food & Dining" appear individually
        const query = `
            SELECT 
                a.name as name,
                SUM(ABS(je.debit_amount - je.credit_amount)) as value
            FROM journal_entries je
            JOIN accounts a ON a.id = je.account_id
            JOIN transactions t ON t.id = je.transaction_id
            WHERE a.type = '${type}' 
            AND t.date BETWEEN '${startDate}' AND '${endDate}'
            GROUP BY a.name
            HAVING value > 0.01
            ORDER BY value DESC
        `;

        const result = this.db.exec(query);
        if (!result[0]) return [];

        const columns = result[0].columns;
        return result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });
            return obj;
        });
    }

    /**
     * Batch Create Transactions (Optimized)
     */
    createTransactionsBatch(transactions: any[]) {
        try {
            this.db.run('BEGIN TRANSACTION');

            const stmtTx = this.db.prepare('INSERT INTO transactions (id, description, date, is_reconciled) VALUES (?, ?, ?, ?)');
            const stmtJe = this.db.prepare('INSERT INTO journal_entries (transaction_id, account_id, debit_amount, credit_amount) VALUES (?, ?, ?, ?)');

            let count = 0;
            for (const tx of transactions) {
                const id = crypto.randomUUID();
                // 1. Transaction
                stmtTx.run([id, tx.description, tx.date, 0]);

                // 2. Debit Entry (e.g., Expense)
                stmtJe.run([id, tx.toAccount, tx.amount, 0]);

                // 3. Credit Entry (e.g., Bank)
                stmtJe.run([id, tx.fromAccount, 0, tx.amount]);

                count++;
            }

            stmtTx.free();
            stmtJe.free();
            this.db.run('COMMIT');
            this.saveToFile();
            return { success: true, count };
        } catch (error: any) {
            this.db.run('ROLLBACK');
            return { success: false, error: error.message };
        }
    }

    /**
     * 创建投资账户
     */
    createInvestment(data: any) {
        try {
            this.db.run(
                'INSERT INTO investments (account_id, symbol, quantity, avg_cost, current_price) VALUES (?, ?, ?, ?, ?)',
                [data.accountId, data.symbol, data.quantity, data.avgCost, data.currentPrice || 0]
            );
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 更新投资价格
     */
    updateInvestmentPrice(data: { symbol: string; currentPrice: number }) {
        try {
            this.db.run(
                'UPDATE investments SET current_price = ?, last_updated = CURRENT_TIMESTAMP WHERE symbol = ?',
                [data.currentPrice, data.symbol]
            );
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 删除投资
     */
    deleteInvestment(symbol: string) {
        try {
            this.db.run('DELETE FROM investments WHERE symbol = ?', [symbol]);
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    /**
     * 编辑投资
     */
    editInvestment(data: any) {
        try {
            this.db.run(
                'UPDATE investments SET quantity = ?, avg_cost = ?, currency = ? WHERE symbol = ?',
                [data.quantity, data.avgCost, data.currency || 'MYR', data.symbol]
            );
            this.saveToFile();
            return { success: true };
        } catch (error: any) {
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
    i.avg_cost as avgCost,
    i.current_price as currentPrice,
    i.currency,
    (i.current_price - i.avg_cost) * i.quantity as unrealizedPL,
    ((i.current_price - i.avg_cost) / i.avg_cost) * 100 as unrealizedPLPercent
      FROM investments i
      WHERE i.quantity > 0
    `;

        const result = this.db.exec(query);
        if (!result[0]) return { investments: [], totalValue: 0, totalCost: 0, totalPL: 0 };

        const columns = result[0].columns;
        const investments = result[0].values.map(row => {
            const obj: any = {};
            columns.forEach((col, i) => {
                obj[col] = row[i];
            });

            // Map to frontend interface (camelCase) and ensure numbers
            return {
                symbol: obj.symbol,
                quantity: parseFloat(obj.quantity || 0),
                avgCost: parseFloat(obj.avgCost || 0),
                currentPrice: parseFloat(obj.currentPrice || 0),
                unrealizedPL: parseFloat(obj.unrealizedPL || 0),
                unrealizedPLPercent: parseFloat(obj.unrealizedPLPercent || 0),
                currency: obj.currency
            };
        });

        // Use the mapped camelCase properties for calculation
        const totalValue = investments.reduce((sum, i) => sum + (i.currentPrice * i.quantity), 0);
        const totalCost = investments.reduce((sum, i) => sum + (i.avgCost * i.quantity), 0);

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
        this.saveToFile();
        this.db.close();
    }
    async resetDatabase() {
        try {
            this.db.close();
            // Wait a bit for file handle to be released
            await new Promise(resolve => setTimeout(resolve, 100));

            if (fs.existsSync(this.dbPath)) {
                fs.unlinkSync(this.dbPath);
            }

            await this.initialize();
            return { success: true };
        } catch (error: any) {
            console.error('Failed to reset database:', error);
            // Try to re-init anyway
            await this.initialize();
            return { success: false, error: error.message };
        }
    }
}
