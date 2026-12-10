export type FinancialGoal = {
  id: string;
  name: string;
  priority: number;
  targetAmountCents: number;
  durationMonths: number;
  monthlyAmountCents: number;
  plannedMonthlyCents: number;
  monthlyContributionInputCents: number;
  estimatedMonthsAtCurrentPace: number | null;
  confirmedThisMonthCents: number;
  isConfirmedThisMonth: boolean;
  reservedAmountCents: number;
  reservedBeforeMonthCents: number;
};

export type FinancialGoalInput = {
  name: string;
  priority: number;
  targetAmountCents: number;
  durationMonths: number;
};

export type FinancialGoalContributionInput = {
  amountCents: number;
};

export type FinancialGoalsData = {
  goals: FinancialGoal[];
  monthlyPlanCents: number;
};
