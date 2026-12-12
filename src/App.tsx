import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { CollectionsPage } from './pages/CollectionsPage.tsx';
import { CollectionDetailPage } from './pages/CollectionDetailPage.tsx';
import { FramesDirectoryPage } from './pages/FramesDirectoryPage.tsx';
import { FrameDetailPage } from './pages/FrameDetailPage.tsx';
import { CreateFramePage } from './pages/CreateFramePage.tsx';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage.tsx';
import { DashboardFramesPage } from './pages/DashboardFramesPage.tsx';
import { DashboardCollectionsPage } from './pages/DashboardCollectionsPage.tsx';

function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-8">
        <h1 className="text-2xl font-bold text-white">Page not found</h1>
        <p className="mt-2 text-sm text-[#C5D2E8]">
          The page you requested does not exist on NodeFrame.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <div className="flex min-h-screen flex-col bg-[#203D6D] text-white">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/collections" element={<CollectionsPage />} />
                <Route path="/collections/:slug" element={<CollectionDetailPage />} />
                <Route path="/frames" element={<FramesDirectoryPage />} />
                <Route path="/frame/:slug" element={<FrameDetailPage />} />
                <Route path="/create" element={<CreateFramePage />} />
                <Route path="/dashboard" element={<DashboardOverviewPage />} />
                <Route path="/dashboard/frames" element={<DashboardFramesPage />} />
                <Route path="/dashboard/collections" element={<DashboardCollectionsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
