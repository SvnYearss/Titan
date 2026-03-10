import { create } from 'zustand';

interface Transaction {
    id: string;
    description: string;
    date: string;
    is_reconciled: boolean;
    tags: string[];
    entries: {
        id: string;
        debit_amount: number;
        credit_amount: number;
        currency: string;
        account_name: string;
        account_type: string;
    }[];
}

interface TransactionStore {
    transactions: Transaction[];
    isLoading: boolean;

    fetchTransactions: (filters?: any) => Promise<void>;
    createSimpleTransaction: (data: any) => Promise<void>;
    createAdvancedTransaction: (data: any) => Promise<void>;
    deleteTransaction: (id: string) => Promise<void>;
}

export const useTransactionStore = create<TransactionStore>((set, get) => ({
    transactions: [],
    isLoading: false,

    fetchTransactions: async (filters = {}) => {
        set({ isLoading: true });
        try {
            const data = await window.electron.getTransactions(filters);
            set({ transactions: data, isLoading: false });
        } catch (error) {
            console.error('获取交易失败:', error);
            set({ isLoading: false });
        }
    },

    createSimpleTransaction: async (data) => {
        const result = await window.electron.createSimpleTransaction(data);
        if (result.success) {
            // 刷新列表
            await get().fetchTransactions();
        } else {
            throw new Error(result.error);
        }
    },

    createAdvancedTransaction: async (data) => {
        const result = await window.electron.createAdvancedTransaction(data);
        if (result.success) {
            await get().fetchTransactions();
        } else {
            throw new Error(result.error);
        }
    },

    deleteTransaction: async (id) => {
        const result = await window.electron.deleteTransaction(id);
        if (result.success) {
            set((state) => ({
                transactions: state.transactions.filter((t) => t.id !== id),
            }));
        } else {
            throw new Error(result.error);
        }
    },
}));
