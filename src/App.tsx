/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RequireAdmin, RequireStudent } from './components/RouteGuards';
import { LandingPage } from './pages/LandingPage';
import { StudentSignupPage } from './pages/StudentSignupPage';
import { StudentLoginPage } from './pages/StudentLoginPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { ExamPage } from './pages/ExamPage';
import { ResultsPage } from './pages/ResultsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/student/signup" element={<StudentSignupPage />} />
          <Route path="/student/login" element={<StudentLoginPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            path="/student/dashboard"
            element={
              <RequireStudent>
                <StudentDashboardPage />
              </RequireStudent>
            }
          />
          <Route
            path="/exam"
            element={<Navigate to="/student/dashboard" replace />}
          />
          <Route
            path="/exam/:examId"
            element={
              <RequireStudent>
                <ExamPage />
              </RequireStudent>
            }
          />
          <Route
            path="/exam/:examId/:courseId"
            element={
              <RequireStudent>
                <ExamPage />
              </RequireStudent>
            }
          />
          <Route
            path="/results"
            element={
              <RequireStudent>
                <ResultsPage />
              </RequireStudent>
            }
          />

          <Route
            path="/admin/dashboard"
            element={
              <RequireAdmin>
                <AdminDashboardPage />
              </RequireAdmin>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
