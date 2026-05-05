import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Dealers from './pages/Dealers';
import DealerDetail from './pages/dealer/DealerDetail';
import DealerLogs from './pages/dealer/DealerLogs';
import Analytics from './pages/Analytics';
import Playground from './pages/Playground';
import Skills from './pages/Skills';
import KnowledgeBase from './pages/KnowledgeBase';
import Channels from './pages/Channels';
import APIs from './pages/APIs';
import Bots from './pages/Bots';
import BotDetail from './pages/BotDetail';
import AssistantHub from './pages/AssistantHub';
import Oficina from './pages/Oficina';

function RequireAuth({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        path="/*"
        element={
          <RequireAuth>
            <Layout>
              <Routes>
                <Route index element={<Overview />} />
                <Route path="overview" element={<Overview />} />
                <Route path="dealers" element={<Dealers />} />
                <Route path="dealer/:id" element={<DealerDetail />} />
                <Route path="dealer/:id/logs" element={<DealerLogs />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="channels" element={<Channels />} />
                {/* Legacy redirect */}
                <Route path="apis" element={<Navigate to="/assistant/apis" replace />} />
                <Route path="skills" element={<Navigate to="/assistant/skills" replace />} />
                <Route path="playground" element={<Navigate to="/assistant/playground" replace />} />
                {/* Asistente section */}
                <Route path="assistant/playground" element={<Playground />} />
                <Route path="assistant/skills" element={<Skills />} />
                <Route path="assistant/knowledge" element={<KnowledgeBase />} />
                <Route path="assistant/apis" element={<APIs />} />
                <Route path="assistant/identities" element={<Bots />} />
                <Route path="assistant/identities/:id" element={<BotDetail />} />
                <Route path="assistant" element={<AssistantHub />} />
                <Route path="oficina" element={<Oficina />} />
                <Route path="*" element={<Navigate to="/dealers" replace />} />
              </Routes>
            </Layout>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
