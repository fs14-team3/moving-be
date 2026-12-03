# 무빙 데이터 모델

## 계정과 매칭

```mermaid
erDiagram
    users ||--o{ social_accounts : "소셜 계정"
    users ||--o| customer_profiles : "고객 프로필"
    users ||--o| mover_profiles : "기사님 프로필"
    customer_profiles ||--o{ favorites : "찜"
    mover_profiles ||--o{ favorites : "찜 대상"
    customer_profiles ||--o{ move_requests : "견적 요청"
    move_requests ||--o{ move_request_items : "이삿짐과 수량"
    move_requests ||--o{ designated_requests : "지정 요청"
    mover_profiles ||--o{ designated_requests : "지정 대상"
    move_requests ||--o{ quotes : "받은 견적"
    mover_profiles ||--o{ quotes : "보낸 견적"
    move_requests ||--o{ request_rejections : "요청 반려"
    mover_profiles ||--o{ request_rejections : "반려한 기사님"
    users {
        uuid id PK
    }
    social_accounts {
        uuid id PK
        uuid user_id FK
    }
    customer_profiles {
        uuid user_id PK, FK
    }
    mover_profiles {
        uuid user_id PK, FK
    }
    favorites {
        uuid customer_id PK, FK
        uuid mover_id PK, FK
    }
    move_requests {
        uuid id PK
        uuid customer_id FK
        move_request_status status
    }
    move_request_items {
        uuid move_request_id PK, FK
        text item PK
        int quantity
    }
    designated_requests {
        uuid move_request_id PK, FK
        uuid mover_id PK, FK
    }
    quotes {
        uuid id PK
        uuid move_request_id FK
        uuid mover_id FK
        quote_status status
    }
    request_rejections {
        uuid move_request_id PK, FK
        uuid mover_id PK, FK
    }
```

## 채팅과 알림

```mermaid
erDiagram
    quotes ||--o| chat_rooms : "견적별 대화방"
    chat_rooms ||--o{ chat_participants : "참여자"
    users ||--o{ chat_participants : "참여한 방"
    chat_rooms ||--o{ messages : "대화 내역"
    users ||--o{ messages : "보낸 메시지"
    messages ||--o{ chat_images : "첨부 사진"
    users ||--o{ chat_images : "업로드한 사용자"
    users ||--o{ notifications : "수신한 알림"
    move_requests |o--o{ notifications : "관련 요청"
    quotes |o--o{ notifications : "관련 견적"
    chat_rooms {
        uuid id PK
        uuid quote_id FK, UK
    }
    chat_participants {
        uuid chat_room_id PK, FK
        uuid user_id PK, FK
        timestamptz last_read_at
    }
    messages {
        uuid id PK
        uuid chat_room_id FK
        uuid sender_id FK
    }
    chat_images {
        uuid id PK
        uuid message_id FK
        uuid uploader_id FK
        uuid upload_id UK
        text image_key UK
    }
    notifications {
        uuid id PK
        uuid user_id FK
        uuid move_request_id FK
        uuid quote_id FK
    }
```

## 이사 당일 기록

```mermaid
erDiagram
    quotes ||--o{ move_progress : "진행 단계"
    quotes ||--o{ proof_photos : "작업 사진"
    quotes ||--o{ damage_reports : "파손 접수"
    damage_reports ||--o{ damage_photos : "접수한 사진"
    move_progress {
        uuid quote_id PK, FK
        move_progress_step step PK
    }
    proof_photos {
        uuid id PK
        uuid quote_id FK
        text image_key
        text thumbnail_key
    }
    damage_reports {
        uuid id PK
        uuid quote_id FK
    }
    damage_photos {
        uuid report_id PK, FK
        int position PK
        text image_key
        text thumbnail_key
    }
```

## 리뷰와 분석

```mermaid
erDiagram
    quotes ||--o| reviews : "고객 후기"
    mover_profiles ||--o| review_summaries : "기사님별 요약"
    reviews ||--o{ review_keyword_mentions : "원문 근거"
    review_keywords ||--o{ review_keyword_mentions : "언급된 키워드"
    reviews ||--o| review_keyword_analyses : "분석 완료 기록"
    reviews ||--o| review_keyword_recoveries : "재시도 기록"
    reviews {
        uuid id PK
        uuid quote_id FK, UK
    }
    review_summaries {
        uuid id PK
        uuid mover_id FK, UK
        int review_count
    }
    review_keywords {
        uuid id PK
        text name UK
        review_keyword_base_key base_key UK
    }
    review_keyword_mentions {
        uuid id PK
        uuid review_id FK
        uuid keyword_id FK
        text evidence
        int start
        int end
    }
    review_keyword_analyses {
        uuid review_id PK, FK
    }
    review_keyword_recoveries {
        uuid review_id PK, FK
    }
```
