import { ItemPage } from '@/components/ItemPage';
import { pageMeta } from '@/lib/meta';

export const metadata = pageMeta(
  '/',
  '앉아 보라길래: 지금 의자부터 해 보는 의자 테스트',
  'AI가 직접 앉아 보라던 의자. 무엇을 확인하라고 했는지 단계로 풀어, 지금 앉은 의자와 매장 의자를 비교합니다.',
  'chair',
);

export default function ChairPage() {
  return <ItemPage itemKey="chair" />;
}
