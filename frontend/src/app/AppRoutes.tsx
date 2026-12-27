import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { UserRole } from '../common';
import { featureRoutes } from '../common/features';
import { FeatureRoute } from './routing/FeatureRoute';
import { ProtectedRoute } from './routing/ProtectedRoute';
import { PublicOnlyRoute } from './routing/PublicOnlyRoute';
import { RoleRoute } from './routing/RoleRoute';

const AppShell = lazy(() => import('./layout/AppShell'));
const MorePage = lazy(() => import('./navigation/MorePage'));
const AboutPage = lazy(() => import('../public/about/AboutPage'));
const LoginPage = lazy(() => import('../public/login/LoginPage'));
const AiAssistPage = lazy(() => import('./ai-assist/AiAssistPage'));
const HomePage = lazy(() => import('./home/HomePage'));
const HousePage = lazy(() => import('./house/HousePage'));
const ExpensesPage = lazy(() => import('./expenses/ExpensesPage'));
const EmisPage = lazy(() => import('./emis/EmisPage'));
const SpendingJournalsPage = lazy(() => import('./spending-journals/SpendingJournalsPage'));
const TagsPage = lazy(() => import('./tags/TagsPage'));
const ReportsPage = lazy(() => import('./reports/ReportsPage'));
const CategoriesPage = lazy(() => import('./categories/CategoriesPage'));
const UsersPage = lazy(() => import('./users/UsersPage'));

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/about" element={<AboutPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/home" replace />} />
              <Route path="/more" element={<MorePage />} />
              <Route path="/home" element={<HomePage />} />
              <Route
                path={featureRoutes.houseConstruction.path}
                element={
                  <FeatureRoute feature="houseConstruction">
                    <HousePage />
                  </FeatureRoute>
                }
              />
              <Route
                path={featureRoutes.aiAssist.path}
                element={
                  <FeatureRoute feature="aiAssist">
                    <AiAssistPage />
                  </FeatureRoute>
                }
              />
              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/emis" element={<EmisPage />} />
              <Route path="/spending-journals" element={<SpendingJournalsPage />} />
              <Route path="/tags" element={<TagsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route
                path="/categories"
                element={
                  <RoleRoute allowedRoles={[UserRole.Admin]}>
                    <CategoriesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <RoleRoute allowedRoles={[UserRole.Admin]}>
                    <UsersPage />
                  </RoleRoute>
                }
              />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

function RouteFallback() {
  return (
    <main className="grid min-h-screen place-items-center bg-transparent px-5 text-zinc-900">
      <p className="text-sm font-medium text-zinc-400">Loading...</p>
    </main>
  );
}
