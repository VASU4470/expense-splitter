-- CreateTable
CREATE TABLE "BalanceReminder" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "fromParticipantId" TEXT NOT NULL,
    "toParticipantId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "emailed" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT,
    "createdByDevice" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BalanceReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BalanceReminder_groupId_createdAt_idx" ON "BalanceReminder"("groupId", "createdAt");

-- AddForeignKey
ALTER TABLE "BalanceReminder" ADD CONSTRAINT "BalanceReminder_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
