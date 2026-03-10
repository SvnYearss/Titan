import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, FileText, LayoutDashboard, Settings, FileInput } from 'lucide-react';

interface CommandPaletteProps {
    isOpen: boolean;
    onClose: () => void;
    onOpenImport: () => void;
}

export default function CommandPalette({ isOpen, onClose, onOpenImport }: CommandPaletteProps) {
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);

    const commands = [
        {
            id: 'new-tx',
            label: 'New Transaction',
            icon: Plus,
            shortcut: 'N',
            action: () => { navigate('/ledger'); }, // Ideally open modal, but nav for now
        },
        {
            id: 'dashboard',
            label: 'Go to Dashboard',
            icon: LayoutDashboard,
            shortcut: 'D',
            action: () => navigate('/'),
        },
        {
            id: 'reports',
            label: 'View Reports',
            icon: FileText,
            shortcut: 'R',
            action: () => navigate('/reports'),
        },
        {
            id: 'import',
            label: 'Import from CSV',
            icon: FileInput,
            shortcut: 'I',
            action: () => { onOpenImport(); },
        },
        {
            id: 'settings',
            label: 'Settings',
            icon: Settings,
            shortcut: 'S',
            action: () => navigate('/settings'),
        },
    ];

    const filteredCommands = commands.filter(cmd =>
        cmd.label.toLowerCase().includes(search.toLowerCase())
    );

    useEffect(() => {
        if (isOpen) {
            setSearch('');
            setActiveIndex(0);
        }
    }, [isOpen]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isOpen) return;

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex(i => (i + 1) % filteredCommands.length);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex(i => (i - 1 + filteredCommands.length) % filteredCommands.length);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                filteredCommands[activeIndex]?.action();
                onClose();
            } else if (e.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, filteredCommands, activeIndex, onClose]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[20vh] bg-black/60 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-2xl bg-slate-900 border border-slate-700/50 rounded-xl shadow-2xl overflow-hidden glass-strong">
                <div className="flex items-center gap-3 p-4 border-b border-slate-700/50">
                    <Search className="text-slate-400" size={20} />
                    <input
                        type="text"
                        autoFocus
                        placeholder="Type a command or search..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="flex-1 bg-transparent border-none outline-none text-slate-100 placeholder:text-slate-500 text-lg"
                    />
                    <div className="flex gap-2">
                        <span className="text-xs bg-slate-800 text-slate-400 px-2 py-1 rounded">ESC</span>
                    </div>
                </div>

                <div className="py-2 max-h-[60vh] overflow-y-auto">
                    {filteredCommands.map((cmd, index) => {
                        const Icon = cmd.icon;
                        const isActive = index === activeIndex;
                        return (
                            <div
                                key={cmd.id}
                                className={`px-4 py-3 flex items-center justify-between cursor-pointer transition-colors ${isActive ? 'bg-primary-500/10 border-l-2 border-primary-500' : 'hover:bg-slate-800/50 border-l-2 border-transparent'
                                    }`}
                                onClick={() => {
                                    cmd.action();
                                    onClose();
                                }}
                                onMouseEnter={() => setActiveIndex(index)}
                            >
                                <div className="flex items-center gap-3">
                                    <Icon size={18} className={isActive ? 'text-primary-400' : 'text-slate-400'} />
                                    <span className={isActive ? 'text-primary-100' : 'text-slate-300'}>
                                        {cmd.label}
                                    </span>
                                </div>
                                {cmd.shortcut && (
                                    <span className="text-xs text-slate-500 font-mono bg-slate-800/50 px-2 py-1 rounded">
                                        {cmd.shortcut}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                    {filteredCommands.length === 0 && (
                        <div className="p-8 text-center text-slate-500">
                            No commands found
                        </div>
                    )}
                </div>

                <div className="px-4 py-2 bg-slate-950/30 border-t border-slate-800/50 text-xs text-slate-500 flex justify-between">
                    <span>Pro Tip: Use ↑↓ to navigate, Enter to select</span>
                    <span>Titan Ledger v2.1</span>
                </div>
            </div>
        </div>
    );
}
