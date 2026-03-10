import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import MainLayout from './components/Layout/MainLayout';
import DashboardPage from './pages/DashboardPage';
import LedgerPage from './pages/LedgerPage';
import ReportsPage from './pages/ReportsPage';
import InvestmentsPage from './pages/InvestmentsPage';
import SettingsPage from './pages/SettingsPage';

function App() {
    return (
        <Router>
            <MainLayout>
                <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/ledger" element={<LedgerPage />} />
                    <Route path="/reports" element={<ReportsPage />} />
                    <Route path="/investments" element={<InvestmentsPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                </Routes>
            </MainLayout>
        </Router>
    );
}

export default App;
