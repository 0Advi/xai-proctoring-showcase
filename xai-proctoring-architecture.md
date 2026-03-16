# XAI Proctoring System - Complete Architecture & Data Flow

## Table of Contents
1. System Overview
2. Technology Stack
3. Architecture Components
4. Data Flow
5. Database Schema
6. API Endpoints
7. ML/XAI Pipeline
8. Security & Privacy
9. Deployment Architecture

---

## 1. SYSTEM OVERVIEW

### High-Level Architecture
```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │   Student    │  │   Proctor    │  │   Admin Dashboard    │  │
│  │  Dashboard   │  │  Dashboard   │  │                      │  │
│  └──────────────┘  └──────────────┘  └──────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                        API GATEWAY                               │
│              (Authentication, Rate Limiting, Routing)            │
└─────────────────────────────────────────────────────────────────┘
                              │
                ┌─────────────┼─────────────┐
                ▼             ▼             ▼
┌──────────────────┐  ┌──────────────┐  ┌─────────────────┐
│  Web Application │  │   Real-time  │  │  XAI Processing │
│     Service      │  │   Streaming  │  │     Service     │
│                  │  │   Service    │  │                 │
│  - User Mgmt     │  │  - WebRTC    │  │  - LIME Engine  │
│  - Event Mgmt    │  │  - WebSocket │  │  - Attention    │
│  - Appeals       │  │  - Recording │  │  - Feature Extr │
└──────────────────┘  └──────────────┘  └─────────────────┘
        │                     │                    │
        └─────────────────────┼────────────────────┘
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      MESSAGE QUEUE (Kafka)                       │
│          Topics: video-stream, detection-events, appeals         │
└─────────────────────────────────────────────────────────────────┘
                              │
                ┌─────────────┼─────────────┐
                ▼             ▼             ▼
┌─────────────────┐  ┌──────────────┐  ┌─────────────────┐
│  ML Detection   │  │   Storage    │  │   Analytics     │
│    Service      │  │   Service    │  │    Service      │
│                 │  │              │  │                 │
│ - Face Detect   │  │ - Video S3   │  │ - Statistics    │
│ - Gaze Track    │  │ - Metadata   │  │ - Reports       │
│ - Behavior      │  │ - Logs       │  │ - Insights      │
└─────────────────┘  └──────────────┘  └─────────────────┘
```

---

## 2. TECHNOLOGY STACK

### Frontend Stack
```yaml
Core Framework:
  - React 18 with TypeScript
  - Next.js 14 (SSR/SSG for SEO and performance)
  - Redux Toolkit (state management)

UI/Styling:
  - TailwindCSS (utility-first styling)
  - Framer Motion (animations)
  - Radix UI (accessible components)
  - DM Sans + JetBrains Mono fonts

Real-time Communication:
  - WebRTC (peer-to-peer video)
  - Socket.io Client (real-time events)
  - MediaRecorder API (local recording backup)

Video Processing:
  - OpenCV.js (client-side preprocessing)
  - TensorFlow.js (optional edge ML)
  - Video.js (video playback)

Data Visualization:
  - D3.js (custom XAI visualizations)
  - Recharts (charts and graphs)
  - Canvas API (heatmap overlays)

State & Data:
  - React Query (server state)
  - Zustand (client state)
  - IndexedDB (offline storage)
```

### Backend Stack
```yaml
API Layer:
  - Node.js with Express.js (Web Application Service)
  - Python FastAPI (XAI Processing Service)
  - Go (Real-time Streaming Service - high performance)

Authentication & Security:
  - JWT (access/refresh tokens)
  - OAuth 2.0 (SSO integration)
  - bcrypt (password hashing)
  - Helmet.js (security headers)

Real-time:
  - Socket.io Server (WebSocket)
  - Redis Pub/Sub (message distribution)
  - WebRTC Signaling Server

Message Queue:
  - Apache Kafka (event streaming)
  - Redis Streams (lightweight queuing)

Databases:
  - PostgreSQL 15 (primary relational DB)
  - MongoDB (video metadata, logs)
  - Redis (caching, sessions)
  - Elasticsearch (search, analytics)

Storage:
  - AWS S3 / MinIO (video storage)
  - CloudFront / CDN (content delivery)
```

### ML/AI Stack
```yaml
Deep Learning Frameworks:
  - PyTorch 2.0 (primary ML framework)
  - TensorFlow 2.x (legacy models)
  - ONNX Runtime (model serving)

Computer Vision:
  - OpenCV (preprocessing)
  - Dlib (face detection)
  - MediaPipe (face mesh, pose estimation)

Explainability (XAI):
  - LIME (Local Interpretable Model-agnostic Explanations)
  - SHAP (SHapley Additive exPlanations - alternative)
  - Grad-CAM++ (attention heatmaps)
  - Captum (PyTorch interpretability)

Model Serving:
  - NVIDIA Triton Inference Server
  - TorchServe
  - Docker containers with GPU support

Specialized Models:
  - Face Detection: RetinaFace, MTCNN
  - Gaze Estimation: L2CS-Net, Gaze360
  - Action Recognition: SlowFast, I3D
  - Pose Estimation: OpenPose, HRNet
```

### DevOps & Infrastructure
```yaml
Containerization:
  - Docker & Docker Compose
  - Kubernetes (production orchestration)

CI/CD:
  - GitHub Actions / GitLab CI
  - ArgoCD (GitOps)

Monitoring:
  - Prometheus (metrics)
  - Grafana (dashboards)
  - ELK Stack (logging)
  - Sentry (error tracking)

Infrastructure:
  - Terraform (IaC)
  - AWS / GCP / Azure
  - Cloudflare (CDN, DDoS protection)
```

---

## 3. ARCHITECTURE COMPONENTS

### 3.1 Frontend Architecture

```
src/
├── app/                          # Next.js app directory
│   ├── (auth)/
│   │   ├── login/
│   │   └── register/
│   ├── student/
│   │   ├── dashboard/
│   │   ├── exam/[id]/
│   │   ├── events/
│   │   └── appeals/
│   ├── proctor/
│   │   └── review/
│   └── api/                      # API routes (BFF pattern)
│       ├── auth/
│       ├── events/
│       └── appeals/
│
├── components/
│   ├── ui/                       # Base UI components
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   └── Modal.tsx
│   ├── dashboard/
│   │   ├── StatCard.tsx
│   │   ├── EventCard.tsx
│   │   └── ChartContainer.tsx
│   ├── video/
│   │   ├── VideoPlayer.tsx
│   │   ├── HeatmapOverlay.tsx
│   │   └── TimelineScrubber.tsx
│   └── xai/
│       ├── LIMEVisualization.tsx
│       ├── AttentionMap.tsx
│       └── ConfidenceBar.tsx
│
├── lib/
│   ├── api/                      # API clients
│   │   ├── examApi.ts
│   │   ├── eventsApi.ts
│   │   └── appealsApi.ts
│   ├── webrtc/
│   │   ├── peerConnection.ts
│   │   └── mediaStream.ts
│   ├── websocket/
│   │   └── socketClient.ts
│   └── utils/
│       ├── xaiProcessor.ts       # XAI visualization utilities
│       └── videoProcessor.ts
│
├── hooks/
│   ├── useWebRTC.ts
│   ├── useWebSocket.ts
│   ├── useVideoRecorder.ts
│   └── useEventPolling.ts
│
├── store/
│   ├── examSlice.ts
│   ├── eventsSlice.ts
│   └── userSlice.ts
│
└── types/
    ├── exam.types.ts
    ├── event.types.ts
    └── xai.types.ts
```

### 3.2 Backend Microservices

#### **Service 1: Web Application Service (Node.js/Express)**
```
services/web-app/
├── src/
│   ├── controllers/
│   │   ├── authController.ts
│   │   ├── examController.ts
│   │   ├── eventController.ts
│   │   ├── appealController.ts
│   │   └── userController.ts
│   │
│   ├── services/
│   │   ├── authService.ts
│   │   ├── examService.ts
│   │   ├── eventService.ts
│   │   └── notificationService.ts
│   │
│   ├── models/
│   │   ├── User.ts
│   │   ├── Exam.ts
│   │   ├── Event.ts
│   │   └── Appeal.ts
│   │
│   ├── middleware/
│   │   ├── authMiddleware.ts
│   │   ├── validationMiddleware.ts
│   │   └── rateLimitMiddleware.ts
│   │
│   ├── routes/
│   │   ├── authRoutes.ts
│   │   ├── examRoutes.ts
│   │   ├── eventRoutes.ts
│   │   └── appealRoutes.ts
│   │
│   └── utils/
│       ├── logger.ts
│       ├── errors.ts
│       └── validators.ts
│
├── config/
│   ├── database.ts
│   ├── redis.ts
│   └── kafka.ts
│
└── tests/
    ├── unit/
    └── integration/
```

#### **Service 2: Real-time Streaming Service (Go)**
```
services/streaming/
├── cmd/
│   └── server/
│       └── main.go
│
├── internal/
│   ├── handlers/
│   │   ├── websocket.go
│   │   ├── webrtc.go
│   │   └── recording.go
│   │
│   ├── services/
│   │   ├── stream_manager.go
│   │   ├── peer_connection.go
│   │   └── recorder.go
│   │
│   └── models/
│       ├── session.go
│       └── stream.go
│
├── pkg/
│   ├── signaling/
│   │   └── server.go
│   └── storage/
│       └── s3_client.go
│
└── config/
    └── config.go
```

#### **Service 3: XAI Processing Service (Python/FastAPI)**
```
services/xai-processor/
├── app/
│   ├── api/
│   │   ├── routes/
│   │   │   ├── detection.py
│   │   │   ├── explanation.py
│   │   │   └── analysis.py
│   │   └── dependencies.py
│   │
│   ├── models/
│   │   ├── face_detector.py
│   │   ├── gaze_estimator.py
│   │   ├── behavior_classifier.py
│   │   └── pose_estimator.py
│   │
│   ├── xai/
│   │   ├── lime_explainer.py
│   │   ├── attention_mapper.py
│   │   ├── shap_explainer.py
│   │   └── gradcam.py
│   │
│   ├── services/
│   │   ├── video_processor.py
│   │   ├── frame_extractor.py
│   │   ├── feature_extractor.py
│   │   └── explanation_generator.py
│   │
│   ├── utils/
│   │   ├── preprocessing.py
│   │   ├── postprocessing.py
│   │   └── visualization.py
│   │
│   └── core/
│       ├── config.py
│       └── logging.py
│
├── ml_models/
│   ├── face_detection/
│   ├── gaze_estimation/
│   └── behavior_classification/
│
└── tests/
    ├── test_detection.py
    └── test_xai.py
```

#### **Service 4: ML Detection Service (Python)**
```
services/ml-detection/
├── app/
│   ├── kafka/
│   │   ├── consumer.py
│   │   └── producer.py
│   │
│   ├── detectors/
│   │   ├── face_detector.py
│   │   ├── gaze_tracker.py
│   │   ├── head_pose_detector.py
│   │   ├── multiple_face_detector.py
│   │   └── suspicious_behavior_detector.py
│   │
│   ├── pipeline/
│   │   ├── video_pipeline.py
│   │   ├── frame_processor.py
│   │   └── batch_processor.py
│   │
│   └── storage/
│       ├── event_store.py
│       └── metadata_store.py
│
└── models/
    └── [pre-trained model files]
```

---

## 4. DATA FLOW

### 4.1 Exam Session Flow (Real-time)

```
┌─────────────┐
│   STUDENT   │
│   BROWSER   │
└──────┬──────┘
       │ 1. Start Exam
       │    POST /api/exams/:id/start
       ▼
┌──────────────────────┐
│  Web App Service     │
│  - Validate student  │
│  - Create session    │
│  - Generate token    │
└──────┬───────────────┘
       │ 2. Session Created
       │    Returns: session_id, token, config
       ▼
┌─────────────┐
│   STUDENT   │
│   BROWSER   │◄────────────────┐
└──────┬──────┘                 │
       │ 3. Establish WebSocket  │
       │    ws://streaming:8080  │
       │                         │
       ▼                         │
┌───────────────────────┐       │
│ Streaming Service     │       │
│ - WebSocket handler   │       │
│ - Session validation  │       │
└──────┬────────────────┘       │
       │ 4. Request Media        │
       │    (camera, screen)     │
       │─────────────────────────┘
       │
       │ 5. Stream Video Frames
       │    Via WebSocket (binary)
       ▼
┌───────────────────────┐
│ Streaming Service     │
│ - Frame buffering     │
│ - Segmentation        │
│ - Compression         │
└──────┬────────────────┘
       │ 6. Publish to Kafka
       │    Topic: video-stream
       │    Key: session_id
       ▼
┌───────────────────────┐
│   Apache Kafka        │
│   video-stream topic  │
└──────┬────────────────┘
       │ 7. Consume frames
       │
       ▼
┌───────────────────────┐
│ ML Detection Service  │
│ - Real-time inference │
│ - Frame-by-frame      │
└──────┬────────────────┘
       │ 8. Detection Results
       │
       ├─────────────────┐
       │                 │
       ▼                 ▼
┌─────────────┐   ┌──────────────┐
│  Kafka      │   │  PostgreSQL  │
│  detection- │   │  events      │
│  events     │   │  table       │
└─────────────┘   └──────────────┘
       │
       │ 9. If flagged event
       │
       ▼
┌───────────────────────┐
│ XAI Processing Queue  │
│ - Event enrichment    │
└──────┬────────────────┘
       │ 10. Generate XAI
       │
       ▼
┌───────────────────────┐
│ XAI Processing Svc    │
│ - LIME analysis       │
│ - Attention maps      │
│ - Feature importance  │
└──────┬────────────────┘
       │ 11. XAI Results
       │
       ▼
┌──────────────────┐
│  PostgreSQL      │
│  xai_explanations│
└──────┬───────────┘
       │ 12. Notify student
       │     Via WebSocket
       ▼
┌─────────────┐
│   STUDENT   │
│   BROWSER   │
│ Updates UI  │
└─────────────┘
```

### 4.2 Post-Processing Flow

```
┌─────────────────┐
│  Exam Ends      │
│  - Recording    │
│    complete     │
└────────┬────────┘
         │
         ▼
┌─────────────────────────┐
│ Streaming Service       │
│ - Finalize video chunks │
│ - Upload to S3          │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────┐
│ S3 Storage              │
│ s3://exams/videos/      │
│   session_id.mp4        │
└────────┬────────────────┘
         │
         ├──────────────────┐
         │                  │
         ▼                  ▼
┌────────────────┐  ┌──────────────────┐
│ Kafka Event    │  │ PostgreSQL       │
│ video-ready    │  │ UPDATE session   │
└────────┬───────┘  │ status=completed │
         │          └──────────────────┘
         ▼
┌─────────────────────────┐
│ ML Detection Service    │
│ - Batch processing mode │
│ - Re-analyze entire vid │
│ - Higher quality models │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────┐
│ Detection Results       │
│ - Merge with real-time  │
│ - Deduplicate events    │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────┐
│ XAI Processing Service  │
│ - Batch XAI generation  │
│ - All flagged events    │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────┐
│ PostgreSQL              │
│ - Events finalized      │
│ - XAI complete          │
│ - Ready for review      │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────┐
│ Notification Service    │
│ - Email student         │
│ - Dashboard ready       │
└─────────────────────────┘
```

### 4.3 Student Dashboard Query Flow

```
┌─────────────┐
│   STUDENT   │
│   BROWSER   │
└──────┬──────┘
       │ GET /api/exams/:id/events
       ▼
┌──────────────────────┐
│  API Gateway         │
│  - Auth validation   │
│  - Rate limiting     │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│  Web App Service     │
│  - Check permissions │
└──────┬───────────────┘
       │
       ├────────────────┬─────────────────┐
       ▼                ▼                 ▼
┌─────────────┐  ┌──────────────┐  ┌───────────────┐
│ Redis Cache │  │ PostgreSQL   │  │ MongoDB       │
│ events:*    │  │ events table │  │ video metadata│
└─────────────┘  └──────────────┘  └───────────────┘
       │                │                 │
       └────────────────┴─────────────────┘
                        │
                        ▼
                ┌──────────────┐
                │ Event List   │
                │ + XAI data   │
                └──────┬───────┘
                       │
                       ▼
                ┌─────────────┐
                │   STUDENT   │
                │   BROWSER   │
                │ Renders UI  │
                └─────────────┘
```

### 4.4 Appeal Submission Flow

```
┌─────────────┐
│   STUDENT   │
│   BROWSER   │
└──────┬──────┘
       │ POST /api/events/:id/appeal
       │ Body: { explanation, type }
       ▼
┌──────────────────────┐
│  Web App Service     │
│  - Validate appeal   │
│  - Check permissions │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│  PostgreSQL          │
│  INSERT into appeals │
│  - event_id          │
│  - student_id        │
│  - explanation       │
│  - status=pending    │
└──────┬───────────────┘
       │
       ├────────────────┬─────────────────┐
       ▼                ▼                 ▼
┌─────────────┐  ┌──────────────┐  ┌───────────────┐
│ Kafka       │  │ Notification │  │ Analytics     │
│ appeal-     │  │ Service      │  │ Service       │
│ submitted   │  │ (Email queue)│  │ (Track appeal)│
└─────────────┘  └──────────────┘  └───────────────┘
       │
       ▼
┌──────────────────────┐
│  Proctor Dashboard   │
│  - New appeal alert  │
│  - Review queue      │
└──────────────────────┘
```

### 4.5 XAI Generation Flow (Detailed)

```
┌──────────────────┐
│ Flagged Event    │
│ - event_id       │
│ - video_segment  │
│ - timestamp      │
└────────┬─────────┘
         │
         ▼
┌─────────────────────────┐
│ XAI Processing Service  │
└────────┬────────────────┘
         │
         ├──────────────────────────────┐
         │                              │
         ▼                              ▼
┌──────────────────┐          ┌──────────────────┐
│ Step 1:          │          │ Step 2:          │
│ Load Video       │          │ Extract Frames   │
│ from S3          │──────────▶ - Key frames     │
│                  │          │ - Context window │
└──────────────────┘          └────────┬─────────┘
                                       │
                                       ▼
                              ┌──────────────────┐
                              │ Step 3:          │
                              │ Feature Extract  │
                              │ - Face landmarks │
                              │ - Gaze vector    │
                              │ - Head pose      │
                              │ - Motion         │
                              └────────┬─────────┘
                                       │
                                       ▼
                              ┌──────────────────┐
                              │ Step 4:          │
                              │ LIME Analysis    │
                              │ - Perturb inputs │
                              │ - Re-predict     │
                              │ - Calc weights   │
                              └────────┬─────────┘
                                       │
                                       ▼
                              ┌──────────────────┐
                              │ Step 5:          │
                              │ Attention Map    │
                              │ - Grad-CAM++     │
                              │ - Saliency map   │
                              │ - Overlay coords │
                              └────────┬─────────┘
                                       │
                                       ▼
                              ┌──────────────────┐
                              │ Step 6:          │
                              │ Generate Text    │
                              │ - NLG template   │
                              │ - Human readable │
                              └────────┬─────────┘
                                       │
                                       ▼
                              ┌──────────────────┐
                              │ Step 7:          │
                              │ Store Results    │
                              │ PostgreSQL       │
                              │ xai_explanations │
                              └──────────────────┘
```

---

## 5. DATABASE SCHEMA

### PostgreSQL Schema

```sql
-- Users and Authentication
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL, -- 'student', 'proctor', 'admin'
    institution_id UUID REFERENCES institutions(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    last_login TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_institution ON users(institution_id);

-- Institutions
CREATE TABLE institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    domain VARCHAR(255),
    settings JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Exams
CREATE TABLE exams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    course_code VARCHAR(50),
    institution_id UUID REFERENCES institutions(id),
    instructor_id UUID REFERENCES users(id),
    scheduled_start TIMESTAMP NOT NULL,
    scheduled_end TIMESTAMP NOT NULL,
    duration_minutes INTEGER NOT NULL,
    proctoring_settings JSONB NOT NULL,
    -- Settings: {
    --   "detect_gaze": true,
    --   "detect_multiple_faces": true,
    --   "detect_head_movement": true,
    --   "detect_phone": true,
    --   "sensitivity": "medium",
    --   "auto_submit_threshold": 10
    -- }
    status VARCHAR(20) DEFAULT 'scheduled', -- scheduled, active, completed, cancelled
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_exams_institution ON exams(institution_id);
CREATE INDEX idx_exams_instructor ON exams(instructor_id);
CREATE INDEX idx_exams_scheduled_start ON exams(scheduled_start);

-- Exam Sessions (Individual student exam attempts)
CREATE TABLE exam_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
    student_id UUID REFERENCES users(id) ON DELETE CASCADE,
    started_at TIMESTAMP,
    ended_at TIMESTAMP,
    submitted_at TIMESTAMP,
    status VARCHAR(20) NOT NULL, 
    -- scheduled, in_progress, completed, flagged, under_review, cleared, violation
    video_url TEXT, -- S3 URL
    screen_recording_url TEXT, -- S3 URL
    metadata JSONB,
    -- Metadata: {
    --   "browser": "Chrome 120",
    --   "os": "Windows 11",
    --   "camera_quality": "1080p",
    --   "ip_address": "192.168.1.1",
    --   "location": "approximate"
    -- }
    proctoring_score FLOAT, -- 0-100, calculated from flags
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(exam_id, student_id)
);

CREATE INDEX idx_sessions_exam ON exam_sessions(exam_id);
CREATE INDEX idx_sessions_student ON exam_sessions(student_id);
CREATE INDEX idx_sessions_status ON exam_sessions(status);

-- Flagged Events
CREATE TABLE flagged_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES exam_sessions(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL,
    -- gaze_off_screen, head_turn, multiple_faces, no_face, 
    -- phone_detected, tab_switch, suspicious_object
    timestamp_start TIMESTAMP NOT NULL,
    timestamp_end TIMESTAMP NOT NULL,
    duration_seconds INTEGER GENERATED ALWAYS AS 
        (EXTRACT(EPOCH FROM (timestamp_end - timestamp_start))) STORED,
    risk_level VARCHAR(20) NOT NULL, -- low, medium, high
    confidence_score FLOAT NOT NULL, -- 0-1
    detection_method VARCHAR(50), -- model name
    video_segment_url TEXT, -- S3 URL to clip
    thumbnail_url TEXT, -- S3 URL to thumbnail
    raw_detection_data JSONB,
    -- Raw data: {
    --   "gaze_vector": [0.5, 0.3],
    --   "head_pose": {"yaw": 45, "pitch": 10, "roll": 0},
    --   "face_confidence": 0.95,
    --   "bbox": [100, 100, 200, 200]
    -- }
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMP,
    review_status VARCHAR(20), -- pending, cleared, violation, disputed
    review_notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_events_session ON flagged_events(session_id);
CREATE INDEX idx_events_type ON flagged_events(event_type);
CREATE INDEX idx_events_risk ON flagged_events(risk_level);
CREATE INDEX idx_events_status ON flagged_events(review_status);
CREATE INDEX idx_events_timestamp ON flagged_events(timestamp_start);

-- XAI Explanations
CREATE TABLE xai_explanations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID REFERENCES flagged_events(id) ON DELETE CASCADE,
    xai_method VARCHAR(50) NOT NULL, -- LIME, SHAP, GradCAM, Attention
    explanation_text TEXT NOT NULL, -- Human-readable explanation
    confidence_breakdown JSONB NOT NULL,
    -- {
    --   "overall_confidence": 0.87,
    --   "factors": [
    --     {"feature": "gaze_direction", "weight": 0.42, "direction": "positive"},
    --     {"feature": "duration", "weight": 0.35, "direction": "positive"},
    --     {"feature": "head_stable", "weight": -0.18, "direction": "negative"}
    --   ]
    -- }
    attention_map_url TEXT, -- S3 URL to heatmap image
    feature_importance JSONB,
    visualization_data JSONB,
    -- {
    --   "bbox": [120, 150, 220, 280],
    --   "gaze_point": [450, 200],
    --   "attention_regions": [[100,100,150,150], [300,250,350,300]]
    -- }
    processing_time_ms INTEGER,
    model_version VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_xai_event ON xai_explanations(event_id);
CREATE INDEX idx_xai_method ON xai_explanations(xai_method);

-- Student Appeals
CREATE TABLE appeals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID REFERENCES flagged_events(id) ON DELETE CASCADE,
    student_id UUID REFERENCES users(id) ON DELETE CASCADE,
    appeal_type VARCHAR(50) NOT NULL, 
    -- explanation, dispute, technical_issue, accessibility
    explanation TEXT NOT NULL, -- Student's explanation
    supporting_evidence JSONB,
    -- {
    --   "attachments": ["doc1.pdf", "screenshot.png"],
    --   "timestamps": ["00:45:23"],
    --   "context": "additional context"
    -- }
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- pending, under_review, accepted, rejected, requires_info
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMP,
    reviewer_notes TEXT,
    resolution TEXT, -- Final decision explanation
    submitted_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_appeals_event ON appeals(event_id);
CREATE INDEX idx_appeals_student ON appeals(student_id);
CREATE INDEX idx_appeals_status ON appeals(status);

-- Appeal History (audit trail)
CREATE TABLE appeal_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appeal_id UUID REFERENCES appeals(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL, 
    -- submitted, review_started, info_requested, accepted, rejected
    actor_id UUID REFERENCES users(id),
    notes TEXT,
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Audit Logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(50) NOT NULL, -- exam, session, event, appeal
    entity_id UUID NOT NULL,
    action VARCHAR(50) NOT NULL, -- created, updated, deleted, viewed
    actor_id UUID REFERENCES users(id),
    actor_ip VARCHAR(45),
    changes JSONB, -- Before/after values
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_timestamp ON audit_logs(timestamp);

-- System Settings
CREATE TABLE system_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

### MongoDB Collections

```javascript
// Video Metadata Collection
db.video_metadata.insertOne({
    _id: ObjectId(),
    session_id: "uuid-here",
    video_url: "s3://bucket/session_id.mp4",
    duration_seconds: 10800,
    resolution: "1920x1080",
    fps: 30,
    codec: "h264",
    file_size_bytes: 1073741824,
    chunks: [
        {
            chunk_index: 0,
            start_time: 0,
            end_time: 300,
            url: "s3://bucket/session_id_chunk_0.mp4",
            processed: true,
            detection_run: true
        }
    ],
    processing_status: "completed",
    uploaded_at: ISODate("2024-12-15T10:00:00Z"),
    processed_at: ISODate("2024-12-15T13:30:00Z")
});

// Real-time Detection Logs
db.detection_logs.insertOne({
    _id: ObjectId(),
    session_id: "uuid-here",
    timestamp: ISODate("2024-12-15T10:45:23Z"),
    frame_number: 81693,
    detections: [
        {
            type: "face",
            confidence: 0.98,
            bbox: [120, 150, 320, 400],
            landmarks: {
                left_eye: [180, 220],
                right_eye: [250, 220],
                nose: [215, 280],
                mouth: [215, 340]
            }
        },
        {
            type: "gaze",
            direction: "right",
            vector: [0.7, 0.2],
            confidence: 0.87
        }
    ],
    flags_raised: [
        {
            type: "gaze_off_screen",
            confidence: 0.87,
            event_id: "uuid-or-null"
        }
    ],
    processing_time_ms: 45,
    model_versions: {
        face_detection: "retinaface-v2.1",
        gaze_estimation: "l2cs-net-v1.0"
    }
});

// System Metrics
db.system_metrics.insertOne({
    _id: ObjectId(),
    timestamp: ISODate("2024-12-15T10:00:00Z"),
    service: "ml-detection",
    instance_id: "ml-detector-01",
    metrics: {
        frames_processed: 108000,
        avg_processing_time_ms: 42,
        detection_accuracy: 0.94,
        false_positive_rate: 0.06,
        queue_depth: 15,
        cpu_usage: 0.78,
        gpu_usage: 0.92,
        memory_usage_mb: 4096
    }
});
```

### Redis Data Structures

```redis
# Session Cache (30 min TTL)
SET session:{session_id} '{
    "exam_id": "uuid",
    "student_id": "uuid",
    "status": "in_progress",
    "started_at": "2024-12-15T10:00:00Z",
    "last_heartbeat": "2024-12-15T10:45:00Z"
}' EX 1800

# Live Event Counter
INCR session:{session_id}:event_count
EXPIRE session:{session_id}:event_count 3600

# Real-time Detection Queue
LPUSH detection:queue:high '{
    "session_id": "uuid",
    "frame_data": "base64...",
    "timestamp": "2024-12-15T10:45:23Z"
}'

# User Rate Limiting
INCR ratelimit:{user_id}:api_calls
EXPIRE ratelimit:{user_id}:api_calls 60

# WebSocket Connection Registry
HSET ws:connections {session_id} {connection_id}
EXPIRE ws:connections 7200

# Distributed Lock for XAI Processing
SET lock:xai:{event_id} "processing" NX EX 300
```

---

## 6. API ENDPOINTS

### Authentication APIs

```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
POST   /api/v1/auth/refresh
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/reset-password
GET    /api/v1/auth/verify-email/:token
GET    /api/v1/auth/me
```

### Exam APIs

```
# Exam Management
GET    /api/v1/exams
POST   /api/v1/exams
GET    /api/v1/exams/:id
PATCH  /api/v1/exams/:id
DELETE /api/v1/exams/:id

# Student Exam Access
GET    /api/v1/exams/:id/access-check
POST   /api/v1/exams/:id/start
POST   /api/v1/exams/:id/submit
GET    /api/v1/exams/:id/status
```

### Session APIs

```
GET    /api/v1/sessions/:id
GET    /api/v1/sessions/:id/events
GET    /api/v1/sessions/:id/timeline
POST   /api/v1/sessions/:id/heartbeat
GET    /api/v1/sessions/:id/video
```

### Event APIs

```
GET    /api/v1/events
GET    /api/v1/events/:id
GET    /api/v1/events/:id/xai
GET    /api/v1/events/:id/video-clip
PATCH  /api/v1/events/:id/review
```

### Appeal APIs

```
GET    /api/v1/appeals
POST   /api/v1/appeals
GET    /api/v1/appeals/:id
PATCH  /api/v1/appeals/:id
POST   /api/v1/appeals/:id/review
GET    /api/v1/appeals/:id/history
```

### XAI APIs (Internal)

```
POST   /api/v1/xai/explain
POST   /api/v1/xai/lime
POST   /api/v1/xai/attention-map
GET    /api/v1/xai/models
```

### Streaming APIs (WebSocket/WebRTC)

```
WS     /ws/exam/:session_id
       Events:
         - stream_start
         - frame_data
         - detection_alert
         - heartbeat
         - stream_end

POST   /api/v1/stream/ice-candidate
POST   /api/v1/stream/offer
POST   /api/v1/stream/answer
```

### Analytics APIs

```
GET    /api/v1/analytics/dashboard
GET    /api/v1/analytics/sessions/:id/stats
GET    /api/v1/analytics/events/trends
GET    /api/v1/analytics/appeals/metrics
GET    /api/v1/analytics/xai/accuracy
```

---

## 7. ML/XAI PIPELINE

### 7.1 Detection Models

```python
# Model Registry
DETECTION_MODELS = {
    "face_detection": {
        "model": "RetinaFace",
        "version": "2.1",
        "input_size": (640, 640),
        "confidence_threshold": 0.7,
        "path": "/models/retinaface_v21.onnx"
    },
    "gaze_estimation": {
        "model": "L2CS-Net",
        "version": "1.0",
        "input_size": (224, 224),
        "confidence_threshold": 0.6,
        "path": "/models/l2cs_net_v10.onnx"
    },
    "head_pose": {
        "model": "HRNet",
        "version": "1.2",
        "input_size": (256, 256),
        "path": "/models/hrnet_v12.onnx"
    },
    "behavior_classifier": {
        "model": "SlowFast-ResNet50",
        "version": "2.0",
        "input_frames": 32,
        "path": "/models/slowfast_v20.pt"
    }
}
```

### 7.2 LIME Implementation

```python
# lime_explainer.py
import lime
import numpy as np
from lime.lime_image import LimeImageExplainer

class ProctoringLimeExplainer:
    def __init__(self, model, num_samples=1000):
        self.model = model
        self.explainer = LimeImageExplainer()
        self.num_samples = num_samples
    
    def explain_detection(self, image, prediction, top_features=5):
        """
        Explain why a detection was flagged
        
        Args:
            image: numpy array (H, W, C)
            prediction: model prediction (0-1)
            top_features: number of top features to return
            
        Returns:
            explanation: dict with feature importance
        """
        # Preprocess image
        image_normalized = self._preprocess(image)
        
        # Generate LIME explanation
        explanation = self.explainer.explain_instance(
            image_normalized,
            self._predict_fn,
            top_labels=1,
            hide_color=0,
            num_samples=self.num_samples,
            batch_size=100
        )
        
        # Extract feature importance
        features = self._extract_features(explanation, top_features)
        
        # Generate human-readable text
        explanation_text = self._generate_text(features, prediction)
        
        return {
            "method": "LIME",
            "confidence": float(prediction),
            "features": features,
            "explanation_text": explanation_text,
            "lime_explanation": explanation.as_list()
        }
    
    def _predict_fn(self, images):
        """Prediction function for LIME"""
        predictions = []
        for img in images:
            pred = self.model.predict(img)
            predictions.append([1 - pred, pred])  # [neg, pos]
        return np.array(predictions)
    
    def _extract_features(self, explanation, top_k):
        """Extract top features with weights"""
        features = []
        for feature, weight in explanation.as_list()[:top_k]:
            features.append({
                "feature": self._feature_name(feature),
                "weight": float(weight),
                "direction": "positive" if weight > 0 else "negative"
            })
        return features
    
    def _feature_name(self, feature_str):
        """Map LIME feature to human name"""
        mapping = {
            "gaze": "Gaze direction",
            "head": "Head orientation",
            "eyes": "Eye movement pattern",
            "face": "Facial visibility",
            "duration": "Event duration"
        }
        for key, name in mapping.items():
            if key in feature_str.lower():
                return name
        return "Other factor"
    
    def _generate_text(self, features, confidence):
        """Generate human-readable explanation"""
        top_feature = features[0]
        
        templates = {
            "gaze_off_screen": (
                "Your gaze was directed off-screen {direction} for approximately "
                "{duration} seconds. The AI detected consistent eye movement "
                "patterns indicating focus on an object outside the monitored area."
            ),
            "head_turn": (
                "Your head was turned away from the screen by approximately "
                "{angle} degrees. This movement lasted for {duration} seconds."
            ),
            "multiple_faces": (
                "Multiple faces were detected in your camera view. The system "
                "identified {count} distinct faces with {confidence}% confidence."
            )
        }
        
        # Select appropriate template and fill
        # This is simplified - real implementation would be more sophisticated
        return templates.get("gaze_off_screen", "Detection occurred").format(
            direction="right",
            duration="8",
            confidence=int(confidence * 100)
        )
```

### 7.3 Attention Map Generation

```python
# attention_mapper.py
import torch
import cv2
import numpy as np
from pytorch_grad_cam import GradCAMPlusPlus
from pytorch_grad_cam.utils.image import show_cam_on_image

class AttentionMapper:
    def __init__(self, model, target_layers):
        self.model = model
        self.cam = GradCAMPlusPlus(
            model=model,
            target_layers=target_layers,
            use_cuda=torch.cuda.is_available()
        )
    
    def generate_attention_map(self, image, target_class=None):
        """
        Generate Grad-CAM++ attention heatmap
        
        Args:
            image: numpy array (H, W, C)
            target_class: target class index or None for highest
            
        Returns:
            attention_map: dict with heatmap and overlay
        """
        # Preprocess
        input_tensor = self._preprocess_image(image)
        
        # Generate CAM
        grayscale_cam = self.cam(
            input_tensor=input_tensor,
            targets=[target_class] if target_class else None
        )
        
        # Get first image from batch
        grayscale_cam = grayscale_cam[0, :]
        
        # Create visualization
        rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB) / 255.0
        visualization = show_cam_on_image(
            rgb_image,
            grayscale_cam,
            use_rgb=True
        )
        
        # Find attention regions
        attention_regions = self._find_attention_regions(
            grayscale_cam,
            threshold=0.5
        )
        
        return {
            "heatmap": grayscale_cam.tolist(),
            "visualization": visualization,
            "attention_regions": attention_regions,
            "max_attention": float(np.max(grayscale_cam)),
            "mean_attention": float(np.mean(grayscale_cam))
        }
    
    def _preprocess_image(self, image):
        """Preprocess image for model"""
        # Resize, normalize, convert to tensor
        resized = cv2.resize(image, (224, 224))
        normalized = (resized / 255.0 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
        tensor = torch.FloatTensor(normalized).permute(2, 0, 1).unsqueeze(0)
        return tensor
    
    def _find_attention_regions(self, heatmap, threshold=0.5):
        """Find bounding boxes of high attention regions"""
        # Threshold heatmap
        binary = (heatmap > threshold).astype(np.uint8) * 255
        
        # Find contours
        contours, _ = cv2.findContours(
            binary,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE
        )
        
        # Extract bounding boxes
        regions = []
        for contour in contours:
            x, y, w, h = cv2.boundingRect(contour)
            if w * h > 100:  # Minimum area threshold
                regions.append({
                    "x": int(x),
                    "y": int(y),
                    "width": int(w),
                    "height": int(h),
                    "confidence": float(np.mean(heatmap[y:y+h, x:x+w]))
                })
        
        return regions
```

### 7.4 XAI Processing Pipeline

```python
# xai_pipeline.py
class XAIProcessingPipeline:
    def __init__(self):
        self.lime_explainer = ProctoringLimeExplainer(detection_model)
        self.attention_mapper = AttentionMapper(detection_model, target_layers)
        self.storage = S3Storage()
    
    async def process_event(self, event_id: str, video_segment: np.ndarray):
        """
        Complete XAI processing for a flagged event
        
        Args:
            event_id: UUID of the flagged event
            video_segment: Video frames as numpy array
            
        Returns:
            xai_result: Complete XAI explanation
        """
        # 1. Extract key frame
        key_frame = self._extract_key_frame(video_segment)
        
        # 2. Get model prediction
        prediction = self.detection_model.predict(key_frame)
        
        # 3. Generate LIME explanation
        lime_result = self.lime_explainer.explain_detection(
            key_frame,
            prediction
        )
        
        # 4. Generate attention map
        attention_result = self.attention_mapper.generate_attention_map(
            key_frame
        )
        
        # 5. Create visualization overlay
        visualization = self._create_overlay(
            key_frame,
            attention_result,
            lime_result
        )
        
        # 6. Upload visualization to S3
        viz_url = await self.storage.upload_image(
            visualization,
            f"xai/attention_maps/{event_id}.png"
        )
        
        # 7. Generate comprehensive explanation
        explanation = self._generate_explanation(
            lime_result,
            attention_result,
            prediction
        )
        
        # 8. Store in database
        xai_data = {
            "event_id": event_id,
            "xai_method": "LIME + Attention",
            "explanation_text": explanation,
            "confidence_breakdown": lime_result["features"],
            "attention_map_url": viz_url,
            "feature_importance": lime_result["features"],
            "visualization_data": {
                "attention_regions": attention_result["attention_regions"],
                "max_attention": attention_result["max_attention"]
            }
        }
        
        await self.db.insert_xai_explanation(xai_data)
        
        return xai_data
    
    def _extract_key_frame(self, video_segment):
        """Extract most representative frame"""
        # Use frame with highest motion or middle frame
        middle_idx = len(video_segment) // 2
        return video_segment[middle_idx]
    
    def _create_overlay(self, frame, attention, lime):
        """Create visualization with overlays"""
        # Draw attention heatmap
        overlay = frame.copy()
        
        # Add attention regions (bounding boxes)
        for region in attention["attention_regions"]:
            cv2.rectangle(
                overlay,
                (region["x"], region["y"]),
                (region["x"] + region["width"], region["y"] + region["height"]),
                (74, 123, 247),  # Blue
                3
            )
        
        # Add LIME feature importance overlay
        # This could be arrows, highlights, etc.
        
        return overlay
    
    def _generate_explanation(self, lime_result, attention_result, confidence):
        """Generate comprehensive human-readable explanation"""
        explanation = lime_result["explanation_text"]
        
        # Add attention information
        if attention_result["attention_regions"]:
            explanation += (
                f" The blue box shows where the AI focused its attention "
                f"on your face during analysis."
            )
        
        # Add confidence
        explanation += (
            f" This detection has a confidence level of "
            f"{int(confidence * 100)}%."
        )
        
        return explanation
```

---

## 8. SECURITY & PRIVACY

### 8.1 Security Measures

```yaml
Authentication & Authorization:
  - JWT with RS256 signing
  - Refresh token rotation
  - Role-based access control (RBAC)
  - Multi-factor authentication (MFA) for proctors
  - OAuth 2.0 for institutional SSO

Data Protection:
  - AES-256 encryption at rest
  - TLS 1.3 for data in transit
  - End-to-end encryption for video streams
  - Secure video storage with signed URLs
  - Automatic video deletion after retention period

Network Security:
  - API Gateway rate limiting
  - DDoS protection (Cloudflare)
  - WAF (Web Application Firewall)
  - VPC isolation for services
  - Network segmentation

Privacy:
  - GDPR compliance
  - FERPA compliance (education records)
  - Data minimization
  - Purpose limitation
  - Right to erasure implementation
  - Anonymization for analytics

Video Security:
  - Watermarking
  - Tamper detection
  - Access audit logging
  - Automatic redaction of sensitive info
  - No third-party access without consent
```

### 8.2 Privacy Implementation

```python
# privacy_manager.py
class PrivacyManager:
    async def anonymize_for_analytics(self, session_data):
        """Anonymize session data for analytics"""
        return {
            "session_id_hash": hashlib.sha256(session_data["id"].encode()).hexdigest(),
            "timestamp": session_data["created_at"],
            "duration": session_data["duration_seconds"],
            "event_count": session_data["event_count"],
            "institution": session_data["institution_id"],
            # Remove all PII
        }
    
    async def delete_user_data(self, user_id: str):
        """GDPR right to erasure"""
        # Delete or anonymize all user data
        await self.db.anonymize_sessions(user_id)
        await self.storage.delete_videos(user_id)
        await self.db.delete_user(user_id)
        await self.audit_log("user_deletion", user_id)
    
    async def export_user_data(self, user_id: str):
        """GDPR right to data portability"""
        data = {
            "user": await self.db.get_user(user_id),
            "sessions": await self.db.get_user_sessions(user_id),
            "events": await self.db.get_user_events(user_id),
            "appeals": await self.db.get_user_appeals(user_id)
        }
        return self._sanitize_export(data)
```

---

## 9. DEPLOYMENT ARCHITECTURE

### 9.1 Kubernetes Deployment

```yaml
# kubernetes/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: xai-proctoring-web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: xai-proctoring-web
  template:
    metadata:
      labels:
        app: xai-proctoring-web
    spec:
      containers:
      - name: web-app
        image: xai-proctoring/web-app:latest
        ports:
        - containerPort: 3000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: db-secrets
              key: url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: redis-secrets
              key: url
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "1Gi"
            cpu: "1000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 5

---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ml-detection
spec:
  replicas: 2
  selector:
    matchLabels:
      app: ml-detection
  template:
    metadata:
      labels:
        app: ml-detection
    spec:
      nodeSelector:
        gpu: "true"  # Schedule on GPU nodes
      containers:
      - name: ml-detector
        image: xai-proctoring/ml-detection:latest
        ports:
        - containerPort: 8080
        resources:
          requests:
            nvidia.com/gpu: 1
            memory: "4Gi"
            cpu: "2000m"
          limits:
            nvidia.com/gpu: 1
            memory: "8Gi"
            cpu: "4000m"
        volumeMounts:
        - name: models
          mountPath: /models
          readOnly: true
      volumes:
      - name: models
        persistentVolumeClaim:
          claimName: ml-models-pvc

---
apiVersion: v1
kind: Service
metadata:
  name: xai-proctoring-web
spec:
  type: LoadBalancer
  ports:
  - port: 80
    targetPort: 3000
  selector:
    app: xai-proctoring-web
```

### 9.2 Infrastructure Diagram

```
                      ┌─────────────────┐
                      │   Cloudflare    │
                      │   CDN + WAF     │
                      └────────┬────────┘
                               │
                               ▼
                      ┌─────────────────┐
                      │  Load Balancer  │
                      │   (AWS ALB)     │
                      └────────┬────────┘
                               │
                ┌──────────────┼──────────────┐
                ▼              ▼              ▼
        ┌──────────────┐ ┌──────────┐ ┌──────────────┐
        │   Web App    │ │ Streaming│ │  XAI Proc    │
        │   (ECS)      │ │ (ECS)    │ │  (ECS+GPU)   │
        │   3 replicas │ │ 2 replicas│ │  2 replicas  │
        └──────────────┘ └──────────┘ └──────────────┘
                │              │              │
                └──────────────┼──────────────┘
                               │
                    ┌──────────┼──────────┐
                    ▼          ▼          ▼
            ┌──────────┐ ┌─────────┐ ┌────────┐
            │PostgreSQL│ │  Redis  │ │ Kafka  │
            │   RDS    │ │ElastiCache│ │  MSK  │
            └──────────┘ └─────────┘ └────────┘
                    │
                    ▼
            ┌──────────────┐
            │      S3      │
            │  Video Store │
            └──────────────┘
```

### 9.3 Scaling Strategy

```yaml
Horizontal Pod Autoscaler:
  - Web App: Scale 3-10 pods based on CPU (70%)
  - ML Detection: Scale 2-8 pods based on queue depth
  - Streaming: Scale 2-6 pods based on active connections

Database:
  - PostgreSQL: Multi-AZ RDS with read replicas
  - Redis: ElastiCache cluster mode
  - MongoDB: Atlas replica set

Storage:
  - S3: Lifecycle policies for video archival
  - CloudFront: Global CDN for video delivery

Message Queue:
  - Kafka: 3-broker cluster with replication factor 3
  - Partitioning by session_id for load distribution
```

---

## 10. MONITORING & OBSERVABILITY

```yaml
Metrics (Prometheus):
  - API response times
  - Detection accuracy
  - XAI processing time
  - Queue depths
  - Active sessions
  - Error rates

Logging (ELK):
  - Application logs
  - Audit logs
  - Detection logs
  - Error tracking

Alerting:
  - High error rate: > 5%
  - Queue backup: > 1000 messages
  - Detection latency: > 500ms
  - Service down
  - GPU utilization: > 95%

Dashboards (Grafana):
  - Real-time session monitoring
  - Detection accuracy trends
  - Appeal resolution metrics
  - System health overview
```

---

This architecture provides a comprehensive, scalable, and secure foundation for the XAI proctoring system with clear separation of concerns, robust data flows, and explainable AI at its core.
