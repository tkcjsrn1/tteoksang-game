/* 운영 전용 읽기 명령. 스키마를 생성하거나 변경하지 않는다. */
import pg from 'pg';
import { BetaTotals } from '../server/src/beta';
import { report } from '../server/src/beta-report';
import { KEEP_DAYS } from '../shared/beta';
import { koreaDay } from '../shared/daily';

async function main() {
  const days=Number(process.argv[2]??7);
  const url=process.env.BETA_REPORT_DATABASE_URL;
  if(!url||!Number.isInteger(days)||days<1||days>KEEP_DAYS){
    console.error('읽기 전용 BETA_REPORT_DATABASE_URL과 조회 기간(1~30일)을 확인하세요.');
    process.exitCode=1;
    return;
  }
  const db=new pg.Pool({connectionString:url,max:1,connectionTimeoutMillis:5000,statement_timeout:8000});
  try {
    const today=koreaDay(Date.now());
    const rows=await new BetaTotals(db).read(Math.max(today-days,today-KEEP_DAYS+1));
    const data=report(rows,today,days);
    console.log('한국 날짜 기준, 오늘은 잠정치입니다. 통계에 동의한 브라우저의 하루 첫 판을 기준으로 집계합니다.');
    console.table(data.activity);
    if(data.feedback.length) console.table(data.feedback);
    else console.log('기간 중 제보가 없습니다.');
  } catch {
    process.exitCode=1;
    console.error('베타 합계를 읽지 못했습니다. DB 연결과 beta_counts 조회 권한을 확인하세요.');
  } finally { await db.end(); }
}
await main();
