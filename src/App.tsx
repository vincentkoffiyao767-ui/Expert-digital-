/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppLayout } from './components/layout/AppLayout';
import { RoleRoute } from './components/auth/RoleRoute';
import { AuthGate } from './components/auth/AuthGate';
import { Dashboard } from './pages/Dashboard';
import { Staff } from './pages/Staff';
import { Clients } from './pages/Clients';
import { Packs } from './pages/Packs';
import { Quotes } from './pages/Quotes';
import { Invoices } from './pages/Invoices';
import { Payments } from './pages/Payments';
import { Finances } from './pages/Finances';
import { Contracts } from './pages/Contracts';
import { Projects } from './pages/Projects';
import { Tasks } from './pages/Tasks';
import { Documents } from './pages/Documents';
import { Calendar } from './pages/Calendar';
import { Reports } from './pages/Reports';
import { Assistant } from './pages/Assistant';
import { StudioMarketing } from './pages/StudioMarketing';
import { DataExchange } from './pages/DataExchange';
import { Notifications } from './pages/Notifications';
import { ActivityLog } from './pages/ActivityLog';
import { Security } from './pages/Security';
import { Users } from './pages/Users';
import { Settings } from './pages/Settings';

export default function App() {
  return (
    <AppProvider>
      <AuthGate>
        <BrowserRouter>
          <AppLayout>
            <Routes>
              <Route path="/" element={<RoleRoute module="dashboard"><Dashboard /></RoleRoute>} />
              <Route path="/personnel" element={<RoleRoute module="staff"><Staff /></RoleRoute>} />
              <Route path="/clients" element={<RoleRoute module="clients"><Clients /></RoleRoute>} />
              <Route path="/packs" element={<RoleRoute module="packs"><Packs /></RoleRoute>} />
              <Route path="/devis" element={<RoleRoute module="quotes"><Quotes /></RoleRoute>} />
              <Route path="/facturation" element={<RoleRoute module="invoices"><Invoices /></RoleRoute>} />
              <Route path="/paiements" element={<RoleRoute module="payments"><Payments /></RoleRoute>} />
              <Route path="/finances" element={<RoleRoute module="finances"><Finances /></RoleRoute>} />
              <Route path="/contrats" element={<RoleRoute module="contracts"><Contracts /></RoleRoute>} />
              <Route path="/projets" element={<RoleRoute module="projects"><Projects /></RoleRoute>} />
              <Route path="/taches" element={<RoleRoute module="tasks"><Tasks /></RoleRoute>} />
              <Route path="/documents" element={<RoleRoute module="documents"><Documents /></RoleRoute>} />
              <Route path="/calendrier" element={<RoleRoute module="calendar"><Calendar /></RoleRoute>} />
              <Route path="/rapports" element={<RoleRoute module="reports"><Reports /></RoleRoute>} />
              <Route path="/assistant" element={<RoleRoute module="assistant"><Assistant /></RoleRoute>} />
              <Route path="/studio-ia" element={<RoleRoute module="studio"><StudioMarketing /></RoleRoute>} />
              <Route path="/donnees" element={<RoleRoute module="data"><DataExchange /></RoleRoute>} />
              <Route path="/notifications" element={<RoleRoute module="notifications"><Notifications /></RoleRoute>} />
              <Route path="/activite" element={<RoleRoute module="activity"><ActivityLog /></RoleRoute>} />
              <Route path="/securite" element={<RoleRoute module="security"><Security /></RoleRoute>} />
              <Route path="/utilisateurs" element={<RoleRoute module="users"><Users /></RoleRoute>} />
              <Route path="/parametres" element={<RoleRoute module="settings"><Settings /></RoleRoute>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
        </BrowserRouter>
      </AuthGate>
    </AppProvider>
  );
}
