-- CreateEnum
CREATE TYPE "ExpenseCommentKind" AS ENUM ('NOTE', 'CORRECTION', 'DUPLICATE', 'REMOVE', 'NOT_RECEIVED');

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "createdByDevice" TEXT,
ADD COLUMN     "createdByParticipantId" TEXT,
ADD COLUMN     "createdByUserId" TEXT;

-- CreateTable
CREATE TABLE "ExpenseComment" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "kind" "ExpenseCommentKind" NOT NULL DEFAULT 'NOTE',
    "text" TEXT NOT NULL,
    "participantId" TEXT,
    "createdByUserId" TEXT,
    "createdByDevice" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "ExpenseComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpenseComment_expenseId_createdAt_idx" ON "ExpenseComment"("expenseId", "createdAt");

-- AddForeignKey
ALTER TABLE "ExpenseComment" ADD CONSTRAINT "ExpenseComment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
