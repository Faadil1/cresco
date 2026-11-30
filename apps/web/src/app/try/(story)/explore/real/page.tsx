import type { Metadata } from "next";
import { RealCompanyResearch } from "@/components/family-real-company-research";

export const metadata: Metadata = {
  title: "Real companies - Cresco Family",
  description: "Choose one of four real businesses and follow five short steps: understand it, give a reason, save a dated price, practise a paper trade in imaginary dollars and explain the outcome. No real money or orders.",
};
export default function RealCompaniesExplorePage() { return <RealCompanyResearch/>; }
