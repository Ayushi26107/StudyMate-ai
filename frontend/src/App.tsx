import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DashboardPage } from './pages/DashboardPage';
import { AITutorPage } from './pages/AITutorPage';
import { PDFChatPage } from './pages/PDFChatPage';
import { StudyStudioPage } from './pages/StudyStudioPage';
import { DocumentLibraryPage } from './pages/DocumentLibraryPage';
import { NotesGeneratorPage } from './pages/NotesGeneratorPage';
import { QuizGeneratorPage } from './pages/QuizGeneratorPage';
import { QuizAttemptPage } from './pages/QuizAttemptPage';
import { QuizResultsPage } from './pages/QuizResultsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { StudyPlannerPage } from './pages/StudyPlannerPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { StudyReportsPage } from './pages/StudyReportsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AILearningToolsPage } from './pages/AILearningToolsPage';
import { StudyHubPage } from './pages/StudyHubPage';
import { ProductivityPage } from './pages/ProductivityPage';
import { MistakeRevisionPage } from './pages/MistakeRevisionPage';

function ProtectedPage({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <DashboardLayout>{children}</DashboardLayout>
    </ProtectedRoute>
  );
}

function AdminRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) {
    return (
      <DashboardLayout>
        <AdminDashboardPage />
      </DashboardLayout>
    );
  }
  return <AdminDashboardPage />;
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/admin" element={<AdminRoute />} />

              <Route path="/dashboard" element={<ProtectedPage><DashboardPage /></ProtectedPage>} />
              <Route path="/studio" element={<ProtectedPage><StudyStudioPage /></ProtectedPage>} />
              <Route path="/tutor" element={<ProtectedPage><AITutorPage /></ProtectedPage>} />
              <Route path="/pdf-chat" element={<ProtectedPage><PDFChatPage /></ProtectedPage>} />
              <Route path="/documents" element={<ProtectedPage><DocumentLibraryPage /></ProtectedPage>} />
              <Route path="/notes" element={<ProtectedPage><NotesGeneratorPage /></ProtectedPage>} />
              <Route path="/quiz" element={<ProtectedPage><QuizGeneratorPage /></ProtectedPage>} />
              <Route path="/quiz/attempt/:quizId" element={<ProtectedPage><QuizAttemptPage /></ProtectedPage>} />
              <Route path="/quiz/results/:attemptId" element={<ProtectedPage><QuizResultsPage /></ProtectedPage>} />
              <Route path="/analytics" element={<ProtectedPage><AnalyticsPage /></ProtectedPage>} />
              <Route path="/planner" element={<ProtectedPage><StudyPlannerPage /></ProtectedPage>} />
              <Route path="/flashcards" element={<ProtectedPage><FlashcardsPage /></ProtectedPage>} />
              <Route path="/reports" element={<ProtectedPage><StudyReportsPage /></ProtectedPage>} />
              <Route path="/profile" element={<ProtectedPage><ProfilePage /></ProtectedPage>} />
              <Route path="/settings" element={<ProtectedPage><SettingsPage /></ProtectedPage>} />
              <Route path="/ai-tools" element={<ProtectedPage><AILearningToolsPage /></ProtectedPage>} />
              <Route path="/study-hub" element={<ProtectedPage><StudyHubPage /></ProtectedPage>} />
              <Route path="/workspace" element={<ProtectedPage><ProductivityPage /></ProtectedPage>} />
              <Route path="/quiz/mistakes" element={<ProtectedPage><MistakeRevisionPage /></ProtectedPage>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
