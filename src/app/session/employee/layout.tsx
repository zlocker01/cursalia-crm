import type React from "react";
import type { Metadata } from "next";
import { ToastProvider } from "@/components/toast-provider";
import { getLandingId } from "@/data/getLandingId";
import { DashboardLayoutEmployee } from "@/components/layout/dashboard-layout-employee";

export const metadata: Metadata = {
  title: "Dashboard de Empleado",
  description: "Dashboard para empleados de Carla Ruiz Odontología Integral y Estética",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const landingId = await getLandingId();
  if (!landingId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-2xl font-bold">
          No se encontró el ID de la landing page
        </p>
      </div>
    );
  }
  return (
    <ToastProvider>
      <DashboardLayoutEmployee landingId={landingId}>
        {children}
      </DashboardLayoutEmployee>
    </ToastProvider>
  );
}
