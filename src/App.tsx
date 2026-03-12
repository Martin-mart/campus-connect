import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Courses from "./pages/Courses";
import Sessions from "./pages/Sessions";
import Attendance from "./pages/Attendance";
import AdminPanel from "./pages/AdminPanel";
import BiometricRegistration from "./pages/BiometricRegistration";
import LecturerSessions from "./pages/LecturerSessions";
import LecturerTimetable from "./pages/LecturerTimetable";
import StudentAttendance from "./pages/StudentAttendance";
import AttendanceHistory from "./pages/AttendanceHistory";
import MyIDCard from "./pages/MyIDCard";
import NotFound from "./pages/NotFound";
import PasswordReset from "./pages/PasswordReset";
import AccessDenied from "./pages/AccessDenied";
import SessionExpired from "./pages/SessionExpired";
import UserProfile from "./pages/UserProfile";
import Settings from "./pages/Settings";
import AdminReports from "./pages/AdminReports";
import VerifyID from "./pages/VerifyID";
import MyTimetable from "./pages/MyTimetable";
import AdminTimetable from "./pages/AdminTimetable";
import StudentBiometricRegistration from "./pages/StudentBiometricRegistration";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-accent"></div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-accent"></div>
      </div>
    );
  }
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
            <Route path="/password-reset" element={<PasswordReset />} />
            <Route path="/access-denied" element={<AccessDenied />} />
            <Route path="/session-expired" element={<SessionExpired />} />
            <Route path="/verify" element={<VerifyID />} />
            
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/courses" element={<ProtectedRoute><Courses /></ProtectedRoute>} />
            <Route path="/sessions" element={<ProtectedRoute><Sessions /></ProtectedRoute>} />
            <Route path="/attendance" element={<ProtectedRoute><Attendance /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute><AdminPanel /></ProtectedRoute>} />
            <Route path="/admin/reports" element={<ProtectedRoute><AdminReports /></ProtectedRoute>} />
            <Route path="/admin/timetable" element={<ProtectedRoute><AdminTimetable /></ProtectedRoute>} />
            <Route path="/biometric-registration" element={<ProtectedRoute><BiometricRegistration /></ProtectedRoute>} />
            <Route path="/lecturer-sessions" element={<ProtectedRoute><LecturerSessions /></ProtectedRoute>} />
            <Route path="/lecturer-timetable" element={<ProtectedRoute><LecturerTimetable /></ProtectedRoute>} />
            <Route path="/student-attendance" element={<ProtectedRoute><StudentAttendance /></ProtectedRoute>} />
            <Route path="/student-biometric-registration" element={<ProtectedRoute><StudentBiometricRegistration /></ProtectedRoute>} />
            <Route path="/attendance-history" element={<ProtectedRoute><AttendanceHistory /></ProtectedRoute>} />
            <Route path="/my-id-card" element={<ProtectedRoute><MyIDCard /></ProtectedRoute>} />
            <Route path="/my-timetable" element={<ProtectedRoute><MyTimetable /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><UserProfile /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
