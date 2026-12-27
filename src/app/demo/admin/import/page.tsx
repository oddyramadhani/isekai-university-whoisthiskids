import BulkImportStudio from "@/components/BulkImportStudio";
import { PREVIEW_CHARACTERS } from "@/data/preview-data";

export default function DemoAdminImportPage() {
  return (
    <BulkImportStudio
      isLiveMode={false}
      initialTotalInDatabase={PREVIEW_CHARACTERS.length}
    />
  );
}
