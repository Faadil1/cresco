import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RealJourneyScreen } from "@/components/family-real-journey";
import { isJourneyCompany, isJourneyStep } from "@/lib/family-real-journey";

export const metadata: Metadata = {
  title: "Real companies - Cresco Family",
  description: "One step of the Real companies journey: understand a real business, give a reason, save a dated price, practise a paper trade in imaginary dollars and explain the outcome. No real money or orders.",
};

export default async function RealJourneyPage({ params }: { params: Promise<{ company: string; step: string }> }) {
  const { company, step } = await params;
  if (!isJourneyCompany(company) || !isJourneyStep(step)) notFound();
  return <RealJourneyScreen key={company + "/" + step} company={company} step={step}/>;
}
