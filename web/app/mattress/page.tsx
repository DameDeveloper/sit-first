import type { Metadata } from 'next';
import { ItemPage } from '@/components/ItemPage';

export const metadata: Metadata = {
  title: '누워 보라길래: 집 매트리스부터 해 보는 매트리스 테스트',
  description: 'AI가 직접 누워 보라던 매트리스. 무엇을 확인하라고 했는지 단계로 풀어, 집 매트리스와 매장 매트리스를 견줍니다.',
};

export default function MattressPage() {
  return <ItemPage itemKey="mattress" />;
}
