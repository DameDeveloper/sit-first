/** 숫자 바로 옆에 두는 출처. 여러 질문을 모아 센 숫자는 질문 목록으로 잇고, 거기서 질문마다 원본으로 간다. */
export function Origin({ url }: { url?: string }) {
  return (
    <a href={url ?? '#asks'} className="origin">
      {url ? 'GenRank.com 원본' : 'GenRank.com 원본 목록'}
    </a>
  );
}
