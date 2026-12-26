"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { ChartContainer } from "@/components/charts/chart-container";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const QUAL_PALETTE = [
  "#B89B68",
  "#C9A7A1",
  "#D8B8B2",
  "#8A3B3E",
  "#D6C2A1",
  "#7A6C69",
  "#C6A961",
  "#B78E3D",
  "#DCC8C2",
  "#4E403D",
];

interface TotalClassesChartProps {
  data: {
    serviceNames: string[];
    monthlyData: any[];
    weeklyData: any[];
    yearlyData: any[];
  };
}

export function TotalClassesChart({ data }: TotalClassesChartProps) {
  const [period, setPeriod] = useState<"monthly" | "weekly" | "yearly">("monthly");

  const currentData =
    period === "monthly"
      ? data.monthlyData
      : period === "weekly"
      ? data.weeklyData
      : data.yearlyData;

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Total de Clases Creadas</CardTitle>
            <CardDescription>
              Desglose y distribución por secciones/servicios (Mes, Semana y Año)
            </CardDescription>
          </div>
          <Tabs value={period} onValueChange={(v) => setPeriod(v as any)} className="w-auto">
            <TabsList className="grid grid-cols-3 h-9">
              <TabsTrigger value="weekly" className="text-xs">Semana</TabsTrigger>
              <TabsTrigger value="monthly" className="text-xs">Mes</TabsTrigger>
              <TabsTrigger value="yearly" className="text-xs">Año</TabsTrigger>
            </TabsList>
          </TabsList>
        </div>
      </CardHeader>
      <CardContent>
        {currentData.length === 0 ? (
          <ChartContainer empty="No hay clases creadas registradas" />
        ) : (
          <ChartContainer height={350}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={currentData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip formatter={(value) => [`${value} clases`, ""]} />
                <Legend />
                {data.serviceNames.map((serviceName, idx) => (
                  <Bar
                    key={serviceName}
                    dataKey={serviceName}
                    name={serviceName}
                    fill={QUAL_PALETTE[idx % QUAL_PALETTE.length]}
                    stackId="classes"
                    radius={idx === data.serviceNames.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
