# XAI Proctoring System - Visual Data Flow Diagrams

## 1. High-Level System Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        SD[Student Dashboard<br/>React + Next.js]
        PD[Proctor Dashboard<br/>React + Next.js]
        AD[Admin Dashboard<br/>React + Next.js]
    end

    subgraph "API Gateway Layer"
        AG[API Gateway<br/>Auth, Rate Limit, Routing]
    end

    subgraph "Application Services"
        WAS[Web Application Service<br/>Node.js + Express<br/>User, Exam, Event Management]
        RSS[Real-time Streaming Service<br/>Go + WebRTC<br/>Video Streaming]
        XPS[XAI Processing Service<br/>Python + FastAPI<br/>LIME, Attention Maps]
    end

    subgraph "Message Queue"
        KAFKA[Apache Kafka<br/>video-stream<br/>detection-events<br/>appeals]
    end

    subgraph "Worker Services"
        MLD[ML Detection Service<br/>PyTorch + OpenCV<br/>Face, Gaze, Behavior]
        STS[Storage Service<br/>S3 + CloudFront]
        ANS[Analytics Service<br/>Elasticsearch]
    end

    subgraph "Data Layer"
        PG[(PostgreSQL<br/>Users, Exams, Events)]
        REDIS[(Redis<br/>Cache, Sessions)]
        MONGO[(MongoDB<br/>Logs, Metadata)]
        S3[(S3 Bucket<br/>Videos, Images)]
    end

    SD --> AG
    PD --> AG
    AD --> AG
    
    AG --> WAS
    AG --> RSS
    AG --> XPS
    
    WAS --> KAFKA
    RSS --> KAFKA
    XPS --> KAFKA
    
    KAFKA --> MLD
    KAFKA --> STS
    KAFKA --> ANS
    
    WAS --> PG
    WAS --> REDIS
    RSS --> REDIS
    MLD --> PG
    MLD --> MONGO
    XPS --> PG
    
    STS --> S3
    RSS --> S3
    
    style SD fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style PD fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style AG fill:#FFA940,stroke:#333,stroke-width:2px,color:#fff
    style MLD fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
    style XPS fill:#7B68EE,stroke:#333,stroke-width:2px,color:#fff
```

## 2. Real-time Exam Session Flow

```mermaid
sequenceDiagram
    participant S as Student Browser
    participant AG as API Gateway
    participant WAS as Web App Service
    participant RSS as Streaming Service
    participant K as Kafka
    participant MLD as ML Detection
    participant XPS as XAI Processing
    participant DB as PostgreSQL

    S->>AG: POST /api/exams/:id/start
    AG->>WAS: Validate & Create Session
    WAS->>DB: INSERT exam_session
    DB-->>WAS: session_id
    WAS-->>AG: Session token + config
    AG-->>S: 200 OK {session_id, token}

    Note over S,RSS: WebSocket Connection
    S->>RSS: ws://streaming/session_id
    RSS-->>S: Connection established

    Note over S,RSS: WebRTC Setup
    S->>RSS: WebRTC Offer (SDP)
    RSS-->>S: WebRTC Answer (SDP)
    S->>RSS: ICE Candidates
    RSS-->>S: ICE Candidates

    loop Every Frame (30 FPS)
        S->>RSS: Video Frame (Binary)
        RSS->>K: Publish to video-stream topic
        K->>MLD: Consume frame
        
        alt Detection Triggered
            MLD->>MLD: Run CV Models
            MLD->>K: Publish to detection-events
            MLD->>DB: INSERT flagged_event
            
            K->>XPS: Consume detection event
            XPS->>XPS: Generate LIME + Attention
            XPS->>DB: INSERT xai_explanation
            
            XPS->>RSS: Notify via Redis Pub/Sub
            RSS-->>S: WebSocket alert
            S->>S: Update UI with flag
        end
    end

    S->>AG: POST /api/exams/:id/submit
    AG->>WAS: Finalize session
    WAS->>DB: UPDATE exam_session (completed)
    WAS-->>AG: 200 OK
    AG-->>S: Exam submitted successfully
```

## 3. XAI Processing Pipeline

```mermaid
graph LR
    subgraph "Input"
        FE[Flagged Event<br/>event_id<br/>video_segment<br/>timestamp]
    end

    subgraph "Processing Steps"
        LV[Load Video<br/>from S3]
        EF[Extract Frames<br/>Key frames<br/>Context window]
        FEX[Feature Extraction<br/>Face landmarks<br/>Gaze vector<br/>Head pose]
        
        subgraph "XAI Methods"
            LIME[LIME Analysis<br/>Perturb inputs<br/>Calculate weights]
            ATT[Attention Map<br/>Grad-CAM++<br/>Saliency map]
        end
        
        GEN[Generate Text<br/>Human-readable<br/>explanation]
        VIS[Create Visualization<br/>Overlay heatmap<br/>Bounding boxes]
        STORE[Store Results<br/>PostgreSQL<br/>xai_explanations]
    end

    subgraph "Output"
        OUT[XAI Explanation<br/>- Text explanation<br/>- Feature importance<br/>- Attention map URL<br/>- Confidence breakdown]
    end

    FE --> LV
    LV --> EF
    EF --> FEX
    FEX --> LIME
    FEX --> ATT
    LIME --> GEN
    ATT --> VIS
    GEN --> STORE
    VIS --> STORE
    STORE --> OUT

    style FE fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style LIME fill:#FF6B6B,stroke:#333,stroke-width:2px,color:#fff
    style ATT fill:#FF6B6B,stroke:#333,stroke-width:2px,color:#fff
    style OUT fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
```

## 4. Student Dashboard Query Flow

```mermaid
graph TB
    SB[Student Browser<br/>GET /api/exams/:id/events]
    
    subgraph "API Layer"
        AG[API Gateway<br/>Auth + Rate Limit]
        WAS[Web App Service<br/>Permission Check]
    end

    subgraph "Cache Layer"
        RC[Redis Cache<br/>events:session_id<br/>TTL: 5 min]
    end

    subgraph "Database Layer"
        PG[(PostgreSQL)]
        MG[(MongoDB)]
    end

    subgraph "Response Assembly"
        MERGE[Merge Data<br/>Events + XAI + Video URLs]
    end

    SB -->|HTTP Request| AG
    AG -->|Validate Token| WAS
    
    WAS -->|Check Cache| RC
    
    RC -->|Cache Miss| WAS
    WAS -->|Query Events| PG
    WAS -->|Query Metadata| MG
    
    PG -->|Events + XAI| MERGE
    MG -->|Video Metadata| MERGE
    
    RC -->|Cache Hit| MERGE
    
    MERGE -->|JSON Response| WAS
    WAS -->|200 OK| AG
    AG -->|Response| SB
    
    SB -->|Render UI| SB

    style SB fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style RC fill:#FFA940,stroke:#333,stroke-width:2px,color:#fff
    style MERGE fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
```

## 5. Appeal Submission Flow

```mermaid
sequenceDiagram
    participant S as Student
    participant API as Web App Service
    participant DB as PostgreSQL
    participant K as Kafka
    participant N as Notification Service
    participant P as Proctor Dashboard

    S->>API: POST /api/appeals<br/>{event_id, explanation}
    
    API->>API: Validate Appeal
    API->>DB: INSERT into appeals
    DB-->>API: appeal_id

    par Async Processing
        API->>K: Publish appeal-submitted
        and
        API->>N: Queue email notification
        and
        API->>DB: INSERT audit_log
    end

    API-->>S: 201 Created {appeal_id}

    N->>S: Email: Appeal received
    
    K->>P: Real-time update
    P->>P: Show in review queue

    Note over P: Proctor Reviews

    P->>API: PATCH /api/appeals/:id/review<br/>{status, notes}
    API->>DB: UPDATE appeal (status=accepted)
    DB-->>API: Updated

    API->>N: Queue resolution email
    N->>S: Email: Appeal accepted

    par Real-time Updates
        API->>K: Publish appeal-resolved
        K->>S: WebSocket update
        S->>S: Refresh dashboard
    end
```

## 6. Video Storage & Retrieval Flow

```mermaid
graph TB
    subgraph "Recording Phase"
        REC[Student Camera<br/>Real-time Stream]
        CHUNK[Chunking Service<br/>30-second segments]
        UP[Upload to S3<br/>Multipart upload]
    end

    subgraph "Storage"
        S3[(S3 Bucket<br/>xai-proctoring-videos)]
        CF[CloudFront CDN<br/>Global distribution]
    end

    subgraph "Metadata"
        META[(MongoDB<br/>video_metadata)]
    end

    subgraph "Retrieval Phase"
        REQ[Student Request<br/>View event video]
        SIGN[Generate Signed URL<br/>Expires in 1 hour]
        STREAM[Stream Video<br/>via CloudFront]
    end

    REC -->|WebRTC| CHUNK
    CHUNK -->|Segment| UP
    UP -->|Store| S3
    S3 -->|Index| META
    S3 -->|Cache| CF

    REQ -->|Request video| SIGN
    SIGN -->|Query metadata| META
    META -->|Return S3 key| SIGN
    SIGN -->|Generate URL| S3
    S3 -->|Signed URL| REQ
    REQ -->|Fetch| CF
    CF -->|Video stream| REQ

    style REC fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style S3 fill:#FFA940,stroke:#333,stroke-width:2px,color:#fff
    style CF fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
```

## 7. ML Detection Real-time Pipeline

```mermaid
graph LR
    subgraph "Input Stream"
        VIDEO[Video Frame<br/>1920x1080 @ 30fps]
    end

    subgraph "Preprocessing"
        RESIZE[Resize<br/>640x640]
        NORM[Normalize<br/>Mean, Std]
    end

    subgraph "Detection Models"
        FACE[Face Detection<br/>RetinaFace<br/>Confidence: 0.98]
        GAZE[Gaze Estimation<br/>L2CS-Net<br/>Vector: [0.7, 0.2]]
        POSE[Head Pose<br/>HRNet<br/>Yaw: 45°]
    end

    subgraph "Decision Logic"
        RULE[Rule Engine<br/>Check thresholds<br/>Duration analysis]
        FLAG[Flag Event?<br/>Yes/No]
    end

    subgraph "Actions"
        KAFKA[Kafka Event<br/>detection-events]
        DB[(PostgreSQL<br/>flagged_events)]
        XAI[XAI Queue<br/>Generate explanation]
    end

    VIDEO --> RESIZE
    RESIZE --> NORM
    NORM --> FACE
    NORM --> GAZE
    NORM --> POSE

    FACE --> RULE
    GAZE --> RULE
    POSE --> RULE

    RULE --> FLAG
    
    FLAG -->|Yes| KAFKA
    FLAG -->|Yes| DB
    FLAG -->|Yes| XAI
    FLAG -->|No| END[Continue]

    style VIDEO fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style FACE fill:#FF6B6B,stroke:#333,stroke-width:2px,color:#fff
    style GAZE fill:#FF6B6B,stroke:#333,stroke-width:2px,color:#fff
    style POSE fill:#FF6B6B,stroke:#333,stroke-width:2px,color:#fff
    style FLAG fill:#FFA940,stroke:#333,stroke-width:2px,color:#fff
    style XAI fill:#7B68EE,stroke:#333,stroke-width:2px,color:#fff
```

## 8. Database Relationships (ERD)

```mermaid
erDiagram
    USERS ||--o{ EXAM_SESSIONS : takes
    USERS ||--o{ EXAMS : creates
    INSTITUTIONS ||--o{ USERS : employs
    INSTITUTIONS ||--o{ EXAMS : hosts
    EXAMS ||--o{ EXAM_SESSIONS : has
    EXAM_SESSIONS ||--o{ FLAGGED_EVENTS : contains
    FLAGGED_EVENTS ||--o{ XAI_EXPLANATIONS : explained_by
    FLAGGED_EVENTS ||--o{ APPEALS : has
    USERS ||--o{ APPEALS : submits
    APPEALS ||--o{ APPEAL_HISTORY : tracks

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string role
        uuid institution_id FK
        timestamp created_at
    }

    INSTITUTIONS {
        uuid id PK
        string name
        jsonb settings
    }

    EXAMS {
        uuid id PK
        string title
        uuid institution_id FK
        uuid instructor_id FK
        timestamp scheduled_start
        timestamp scheduled_end
        jsonb proctoring_settings
        string status
    }

    EXAM_SESSIONS {
        uuid id PK
        uuid exam_id FK
        uuid student_id FK
        timestamp started_at
        timestamp ended_at
        string status
        text video_url
        float proctoring_score
    }

    FLAGGED_EVENTS {
        uuid id PK
        uuid session_id FK
        string event_type
        timestamp timestamp_start
        timestamp timestamp_end
        string risk_level
        float confidence_score
        text video_segment_url
        jsonb raw_detection_data
        string review_status
    }

    XAI_EXPLANATIONS {
        uuid id PK
        uuid event_id FK
        string xai_method
        text explanation_text
        jsonb confidence_breakdown
        text attention_map_url
        jsonb visualization_data
    }

    APPEALS {
        uuid id PK
        uuid event_id FK
        uuid student_id FK
        string appeal_type
        text explanation
        string status
        uuid reviewed_by FK
        timestamp submitted_at
    }

    APPEAL_HISTORY {
        uuid id PK
        uuid appeal_id FK
        string action
        uuid actor_id FK
        timestamp timestamp
    }
```

## 9. Kafka Topics & Message Flow

```mermaid
graph TB
    subgraph "Producers"
        RSS[Streaming Service]
        MLD[ML Detection]
        WAS[Web App Service]
    end

    subgraph "Kafka Topics"
        VS[video-stream<br/>Partitions: 10<br/>Retention: 1 hour]
        DE[detection-events<br/>Partitions: 5<br/>Retention: 7 days]
        AP[appeals<br/>Partitions: 3<br/>Retention: 30 days]
    end

    subgraph "Consumers"
        MLD_C[ML Detection<br/>Consumer Group: detectors]
        XPS[XAI Processing<br/>Consumer Group: xai-workers]
        ANS[Analytics Service<br/>Consumer Group: analytics]
        NS[Notification Service<br/>Consumer Group: notifiers]
    end

    RSS -->|Publish frames| VS
    MLD -->|Publish detections| DE
    WAS -->|Publish appeals| AP

    VS -->|Consume| MLD_C
    DE -->|Consume| XPS
    DE -->|Consume| ANS
    AP -->|Consume| NS
    AP -->|Consume| ANS

    style VS fill:#4A7BF7,stroke:#333,stroke-width:2px,color:#fff
    style DE fill:#FFA940,stroke:#333,stroke-width:2px,color:#fff
    style AP fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
```

## 10. Deployment Architecture (AWS)

```mermaid
graph TB
    subgraph "Internet"
        USER[Users<br/>Students, Proctors]
        CF_CDN[CloudFront CDN<br/>Global Edge Locations]
    end

    subgraph "Edge Layer"
        CF_WAF[Cloudflare<br/>WAF + DDoS Protection]
    end

    subgraph "AWS Region: us-east-1"
        subgraph "Availability Zone 1"
            ALB1[Application<br/>Load Balancer]
            
            subgraph "ECS Cluster 1"
                WEB1[Web App<br/>ECS Tasks: 2]
                STREAM1[Streaming<br/>ECS Tasks: 1]
            end
        end

        subgraph "Availability Zone 2"
            ALB2[Application<br/>Load Balancer]
            
            subgraph "ECS Cluster 2"
                WEB2[Web App<br/>ECS Tasks: 2]
                STREAM2[Streaming<br/>ECS Tasks: 1]
            end
        end

        subgraph "GPU Instances"
            ML1[ML Detection<br/>p3.2xlarge<br/>NVIDIA V100]
            ML2[ML Detection<br/>p3.2xlarge<br/>NVIDIA V100]
            XAI1[XAI Processing<br/>p3.2xlarge<br/>NVIDIA V100]
        end

        subgraph "Managed Services"
            RDS[(RDS PostgreSQL<br/>Multi-AZ<br/>Read Replicas: 2)]
            REDIS[(ElastiCache Redis<br/>Cluster Mode)]
            MSK[Managed Kafka<br/>MSK<br/>3 Brokers]
            S3[(S3 Bucket<br/>Intelligent Tiering)]
        end
    end

    USER --> CF_WAF
    CF_WAF --> ALB1
    CF_WAF --> ALB2
    
    ALB1 --> WEB1
    ALB1 --> STREAM1
    ALB2 --> WEB2
    ALB2 --> STREAM2

    WEB1 --> RDS
    WEB2 --> RDS
    WEB1 --> REDIS
    WEB2 --> REDIS
    STREAM1 --> MSK
    STREAM2 --> MSK

    MSK --> ML1
    MSK --> ML2
    MSK --> XAI1

    ML1 --> RDS
    ML2 --> RDS
    XAI1 --> RDS

    STREAM1 --> S3
    STREAM2 --> S3
    S3 --> CF_CDN
    CF_CDN --> USER

    style CF_WAF fill:#FFA940,stroke:#333,stroke-width:2px,color:#fff
    style ML1 fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
    style ML2 fill:#36C98A,stroke:#333,stroke-width:2px,color:#fff
    style XAI1 fill:#7B68EE,stroke:#333,stroke-width:2px,color:#fff
    style S3 fill:#FF6B6B,stroke:#333,stroke-width:2px,color:#fff
```

---

## Summary

This comprehensive visual documentation covers:

1. **System Architecture**: Overall component layout
2. **Real-time Flow**: How exam sessions work end-to-end
3. **XAI Pipeline**: Step-by-step explanation generation
4. **Query Flow**: How students retrieve their data
5. **Appeal Process**: Complete appeal submission and review
6. **Video Management**: Storage and retrieval patterns
7. **ML Detection**: Real-time inference pipeline
8. **Database Design**: Entity relationships
9. **Message Queue**: Kafka topic architecture
10. **Deployment**: AWS infrastructure layout

Each diagram can be rendered using Mermaid.js in markdown viewers or tools like draw.io, Mermaid Live Editor, or directly in GitHub/GitLab.
