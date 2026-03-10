import { create } from 'zustand';

interface Account {
    id: string;
    name: string;
    type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
    parent_id?: string;
    currency: string;
    balance: number;
    children?: Account[];
}

interface AccountStore {
    accounts: Account[];
    accountTree: Account[];
    isLoading: boolean;

    fetchAccounts: () => Promise<void>;
    fetchAccountTree: () => Promise<void>;
    createAccount: (data: Omit<Account, 'id' | 'balance'>) => Promise<void>;
    updateAccount: (data: Partial<Account> & { id: string }) => Promise<void>;
    deleteAccount: (id: string) => Promise<void>;
}

export const useAccountStore = create<AccountStore>((set) => ({
    accounts: [],
    accountTree: [],
    isLoading: false,

    fetchAccounts: async () => {
        set({ isLoading: true });
        try {
            const data = await window.electron.getAccounts();
            console.log('Fetched accounts:', data); // Debug log
            set({ accounts: data, isLoading: false });
        } catch (error) {
            console.error('Failed to fetch accounts:', error);
            set({ isLoading: false });
        }
    },

    fetchAccountTree: async () => {
        set({ isLoading: true });
        try {
            const data = await window.electron.getAccountTree();
            set({ accountTree: data, isLoading: false });
        } catch (error) {
            console.error('获取科目树失败:', error);
            set({ isLoading: false });
        }
    },

    createAccount: async (data) => {
        const result = await window.electron.createAccount(data);
        if (result.success) {
            // 刷新列表
            const accounts = await window.electron.getAccounts();
            const tree = await window.electron.getAccountTree();
            set({ accounts, accountTree: tree });
        } else {
            throw new Error(result.error);
        }
    },

    updateAccount: async (data) => {
        const result = await window.electron.updateAccount(data);
        if (result.success) {
            const accounts = await window.electron.getAccounts();
            const tree = await window.electron.getAccountTree();
            set({ accounts, accountTree: tree });
        } else {
            throw new Error(result.error);
        }
    },

    deleteAccount: async (id) => {
        const result = await window.electron.deleteAccount(id);
        if (result.success) {
            const accounts = await window.electron.getAccounts();
            const tree = await window.electron.getAccountTree();
            set({ accounts, accountTree: tree });
        } else {
            throw new Error(result.error);
        }
    },
}));
