import { CheckScreen } from "@/components/check-screen";
import { CODE_LENGTH } from "@/lib/format";

export default function Page() {
  return <CheckScreen unit={null} codeLength={CODE_LENGTH} />;
}
