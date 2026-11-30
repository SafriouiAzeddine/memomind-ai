import { Cloud, Cpu, Database, HelpCircle } from 'lucide-react';
import type { RecordedSource } from '../../types/ai';
import { Badge } from './Badge';

interface SourceBadgeProps {
  source: RecordedSource | 'LOCAL_INDEX';
}

export function SourceBadge({ source }: SourceBadgeProps) {
  if (source === 'ON_DEVICE') {
    return (
      <Badge tone="success" icon={<Cpu size={12} aria-hidden="true" />}>
        On-device AI (Gemini Nano)
      </Badge>
    );
  }
  if (source === 'IN_CLOUD') {
    return (
      <Badge tone="primary" icon={<Cloud size={12} aria-hidden="true" />}>
        Cloud AI (Firebase AI Logic)
      </Badge>
    );
  }
  if (source === 'LOCAL_INDEX') {
    return (
      <Badge tone="warning" icon={<Database size={12} aria-hidden="true" />}>
        Offline smart index
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" icon={<HelpCircle size={12} aria-hidden="true" />}>
      Source not reported
    </Badge>
  );
}
