import AlertsChecker from "@/components/AlertsChecker";
import Header from "@/components/Header";

const Layout = ({ children }: { children: React.ReactNode }) => (
    <main className="min-h-screen text-gray-400">
        <Header />
        <AlertsChecker />

        <div className="container py-10">{children}</div>
    </main>
);
export default Layout
