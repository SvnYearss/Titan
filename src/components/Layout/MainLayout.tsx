import { ReactNode, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    LayoutDashboard,
    BookOpen,
    BarChart3,
    TrendingUp,
    Settings,
    Wallet
} from 'lucide-react';
import CommandPalette from '../CommandPalette';
import CSVImportModal from '../Modals/CSVImportModal';

interface MainLayoutProps {
    children: ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
    const location = useLocation();
    const [isCommandOpen, setIsCommandOpen] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false); // Placeholder for next step

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setIsCommandOpen(prev => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const navItems = [
        { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/ledger', icon: BookOpen, label: 'Ledger' },
        { path: '/reports', icon: BarChart3, label: 'Reports' },
        { path: '/investments', icon: TrendingUp, label: 'Investments' },
        { path: '/settings', icon: Settings, label: 'Settings' },
    ];

    return (
        <div className="flex h-screen overflow-hidden bg-black">
            <CommandPalette
                isOpen={isCommandOpen}
                onClose={() => setIsCommandOpen(false)}
                onOpenImport={() => {
                    setIsCommandOpen(false);
                    setIsImportOpen(true);
                }}
            />

            <CSVImportModal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
            />

            {/* Sidebar */}
            <aside className="w-64 glass-strong border-r border-slate-800/50 flex flex-col animate-slideInRight">
                {/* Logo */}
                <div className="p-6 border-b border-slate-800/50">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-gradient-to-br from-primary-500 to-primary-600 shadow-lg shadow-primary-500/30">
                            <Wallet className="text-white" size={24} />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold gradient-text">
                                Titan Ledger
                            </h1>
                            <p className="text-xs text-slate-400 mt-0.5">Financial Management</p>
                        </div>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 p-4 space-y-1">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                className={`
                  group flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200
                  ${isActive
                                        ? 'bg-gradient-to-r from-primary-500/20 to-primary-600/20 text-primary-400 border border-primary-500/30 shadow-lg shadow-primary-500/10'
                                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-transparent'
                                    }
                `}
                            >
                                <Icon
                                    size={20}
                                    className={`transition-transform duration-200 ${isActive ? '' : 'group-hover:scale-110'}`}
                                />
                                <span className="font-medium">{item.label}</span>
                            </Link>
                        );
                    })}
                </nav>

                {/* Footer Info */}
                <div className="p-4 border-t border-slate-800/50 text-xs text-slate-500 space-y-1">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                        <span>Version 2.1.0</span>
                    </div>
                    <p className="flex justify-between">
                        <span>🔒 Encrypted</span>
                        <span className="text-slate-600">CMD+K</span>
                    </p>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-auto">
                <div className="p-8">
                    {children}
                </div>
            </main>
        </div>
    );
}
