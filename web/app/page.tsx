import type { Metadata } from 'next';
import { ItemPage } from '@/components/ItemPage';

export const metadata: Metadata = {
  title: '앉아 보라길래: 지금 의자부터 해 보는 의자 테스트',
  description: 'AI가 직접 앉아 보라던 의자. 무엇을 확인하라고 했는지 단계로 풀어, 지금 앉은 의자와 매장 의자를 견줍니다.',
};

export default function ChairPage() {
  return <ItemPage itemKey="chair" />;
}
