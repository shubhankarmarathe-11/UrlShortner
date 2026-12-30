import { Route, Routes } from "react-router-dom";
import LandingPage from "./pages/Landing/LandingPage";
import Login from "./pages/Auth/Login";
import Signup from "./pages/Auth/Signup";
import Dashboard from "./pages/Profile/Dashboard";
import { AnalyticsPage } from "./pages/Profile/AnalyticsPage";
import AuthenticateEmail from "./pages/Auth/AuthenticateEmail";
import FileUpload from "./pages/Upload/FileUpload";
import InstantShare from "./pages/InstantShare/InstantShare";
import { RedirectIfAuthenticated } from "./components/RedirectIfAuthenticated";
import { RequireAuth } from "./components/RequireAuth";

function App() {
  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <LandingPage />
            </>
          }
        />
        <Route
          path="/sign-in"
          element={
            <RedirectIfAuthenticated>
              <Login />
            </RedirectIfAuthenticated>
          }
        />
        <Route
          path="/register"
          element={
            <RedirectIfAuthenticated>
              <Signup />
            </RedirectIfAuthenticated>
          }
        />

        <Route
          path="/authenticate-email"
          element={
            <>
              <AuthenticateEmail />
            </>
          }
        />

        <Route
          path="/change-password"
          element={
            <>
              <AuthenticateEmail />
            </>
          }
        />

        <Route
          path="/dashboard"
          element={
            <>
              <Dashboard />
            </>
          }
        />

        <Route
          path="/dashboard/:_id"
          element={
            <>
              <AnalyticsPage />
            </>
          }
        />

        <Route
          path="/upload"
          element={
            <RequireAuth>
              <FileUpload />
            </RequireAuth>
          }
        />

        <Route
          path="/instant-share"
          element={
            <RequireAuth>
              <InstantShare />
            </RequireAuth>
          }
        />
      </Routes>
    </>
  );
}

export default App;
