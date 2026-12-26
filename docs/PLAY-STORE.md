# 떡상개론 Android 출시 점검표

## 빌드

- 앱 ID는 `io.github.tkcjsrn1.tteoksang`입니다. 버전 이름은 1.0이고 버전 코드는 1입니다. Play Console의 기존 등록 여부와 버전 코드 사용 여부를 업로드 전에 확인합니다.
- Node 22, JDK 21과 Android SDK 36으로 검사합니다. [Google Play 대상 API 안내](https://support.google.com/googleplay/android-developer/answer/11926878?hl=ko)와 [Android Gradle Plugin 호환성](https://developer.android.com/build/releases/agp-8-10-0-release-notes)을 제출 시점에 다시 확인합니다.
- 서버는 변경 사항이 반영된 HTTPS 주소를 사용합니다. 서명 키와 비밀번호는 저장소에 넣지 않습니다. 아래 명령은 PowerShell용입니다.

```powershell
npm ci
npm run build
npm run e2e:launch
$env:VITE_SERVER_URL='https://tteoksang-game.onrender.com'
npm run cap:sync
Remove-Item Env:VITE_SERVER_URL
Set-Location android
.\gradlew.bat :app:bundleRelease
```

앱 화면은 번들에 포함합니다. 지정된 HTTPS 호스트의 `/api/` 요청은 WebView가 처리하고 실시간 게임은 해당 호스트의 WSS로 연결합니다. `server.url`에 원격 앱을 불러오지 않습니다. 웹 로컬 검사 전에는 서버 주소 환경 변수를 지우고 `npm run build`로 다시 빌드합니다. 두 빌드는 같은 dist 폴더를 쓰므로 동시에 돌리지 않습니다.

CI는 서명하지 않은 `android/app/build/outputs/bundle/release/app-release.aab`의 빌드를 검사합니다. Play 제출용은 소유자가 관리하는 업로드 키로 서명합니다. CI는 키를 받거나 Play에 게시하지 않습니다.

## 제출 전에 확인할 사항

배포 후 웹 계정 삭제 경로는 `https://tteoksang-game.onrender.com/#/delete-account`입니다. 제출할 때 실제 서비스 도메인과 일치하는지, 로그아웃 상태에서 앱 설치 없이 페이지가 열리는지 확인합니다. 이 페이지와 별개로 운영자의 문의처와 실제 백업·로그 보존 기간을 반영한 개인정보처리방침을 준비합니다.

- [개발자 계정](https://support.google.com/googleplay/android-developer/answer/6112435?hl=ko)의 1회 등록비는 25달러입니다. 신원과 기기 인증을 완료합니다. [신규 개인 계정 비공개 테스트](https://support.google.com/googleplay/android-developer/answer/14151465?hl=ko)가 적용되면 12명 이상이 14일 연속 참여 상태를 유지한 뒤 프로덕션 액세스를 신청합니다.
- 비공개 테스트용 서버와 DB를 분리합니다. 계정 생성과 로그인, 앱을 종료한 뒤 세션 복귀, 친구 초대, 랭크 대기 취소, 화면 잠금과 재접속, 탈퇴를 테스트 계정으로 확인합니다. 외부 인증은 실제 기기에서 제공자별로 확인한 뒤 켭니다.
- Android 16에서 화면 위아래 잘림, 키보드, 뒤로 가기, 큰 글자, 다크 모드, TalkBack, 가로 회전, 시스템 바와 주문 버튼의 겹침을 확인합니다. 브라우저의 화면 크기 검사는 Android WebView 검사를 대체할 수 없습니다.
- 앱과 웹의 **내 프로필 → 계정 탈퇴** 동선을 포함해 [계정 삭제 안내](https://support.google.com/googleplay/android-developer/answer/13327111?hl=ko)를 검토합니다. 웹에서 삭제를 요청할 수 있는 주소와 앱 이름, 삭제 항목, 보존 항목과 보존 기간을 공개하고 계정 접근을 잃었을 때의 문의 경로를 정합니다.
- 개인정보처리방침 URL, 데이터 보안 양식, 콘텐츠 등급, 광고 여부, 대상 연령, 금융 기능 신고, 검토용 접근 안내와 고객 지원 주소를 실제 설정에 맞춥니다. 스토어 스크린샷에는 로그인·복구 코드와 다른 사람의 정보를 담지 않습니다.

## 비공개 테스트에서 받을 피드백

첫 주문 직전의 예상 결제액, 뉴스와 가격 변화의 이유, 친구 초대 수락 위치를 참가자가 직접 설명할 수 있는지 확인합니다. 자발적으로 다시 플레이한 이유와 중단한 지점을 따로 기록합니다. 테스트 통과 수치로 재미나 학습 성과를 대신 판단하지 않습니다.
