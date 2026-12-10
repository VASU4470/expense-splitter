-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "paymentProof" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "name" TEXT,
ADD COLUMN     "photo" TEXT,
ADD COLUMN     "upiId" TEXT;

-- AlterTable
ALTER TABLE "UserGroup" ADD COLUMN     "participantId" TEXT;
