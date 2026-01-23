# CLAUDE.md - AI Assistant Guide for POP_MON Frontend

## Project Overview

**Project Name:** POP_MON-Frontend (Pump Operation Production Monitoring)
**Purpose:** Real-time manufacturing production monitoring and tracking dashboard
**Framework:** Next.js 14.2.35 with React 18.2.0
**Language:** Mixed JavaScript/TypeScript (mostly JavaScript)
**Database:** Microsoft SQL Server (MSSQL)

This is a production monitoring system for a manufacturing facility that tracks pump production processes, displays real-time status, and provides analytics dashboards for production efficiency analysis.

---

## Technology Stack

### Core Framework
- **Next.js 14.2.35** - React framework with App Router and API routes
- **React 18.2.0** - UI library
- **TypeScript 5.9.3** - Type safety (loose mode: `strict: false`)

### Data & APIs
- **mssql 12.1.0** - Microsoft SQL Server driver for Node.js
- **axios 1.4.0** - HTTP client for API requests

### UI & Visualization
- **recharts 3.6.0** - Chart library for production analytics
- **lucide-react 0.562.0** - Icon library
- **Tailwind CSS 4.1.18** - Utility-first CSS framework

### Development
- **PostCSS** - CSS processing
- **Autoprefixer** - CSS vendor prefixing

---

## Directory Structure

```
/home/user/POP_MON-frontend/
├── component/                          # Reusable React components
│   ├── LeftPlanList.js                # Production plan list sidebar
│   └── RightProcFlow.js               # Process flow visualization panel
│
├── pages/                              # Next.js pages (file-based routing)
│   ├── _app.js                        # App wrapper, imports globals.css
│   ├── index.js                       # Home page with navigation
│   ├── flow.js                        # SVG-based process flow diagram
│   ├── block.js                       # Process blocks summary page
│   ├── Dashboard.js                   # Main production dashboard
│   ├── Productiondashboard.js         # Production analytics component
│   ├── track-v2.js                    # Auto-rotating production monitor
│   ├── trackFe.js                     # Track frontend page
│   │
│   ├── api/                           # Backend API routes (server-side only)
│   │   ├── ping.ts                    # Health check endpoint
│   │   ├── live-grid.ts               # Real-time production status
│   │   ├── today-grid.ts              # Today's work grid data
│   │   ├── live-grid-improved.ts      # Enhanced live grid
│   │   ├── liveAT.ts                  # Live grid (AT variant)
│   │   ├── TodatAT.ts                 # Today's AT data
│   │   ├── ProgressInOut.js           # Progress I/O tracking
│   │   └── process-completion/
│   │       └── index.ts               # Process completion data
│   │
│   ├── mon/                           # Monitoring dashboards
│   │   ├── live-grid.js               # Live grid monitor
│   │   ├── today-grid.js              # Today's work monitor
│   │   ├── today-grid2.js             # Alternative today view
│   │   ├── Todaymonitor.js            # Today monitoring dashboard
│   │   ├── Todaymonitor2.js           # Alternative monitor
│   │   ├── Livemonitor.js             # Live monitoring view
│   │   ├── AutorotatedBoard.js        # Auto-rotating display
│   │   ├── AutoBoardAT.js             # Auto-rotating AT board
│   │   ├── liveAT.js                  # Live AT monitoring
│   │   ├── todayat.js                 # Today AT monitoring
│   │   ├── todayfe.js                 # Today FE monitoring
│   │   ├── ProgressInOut.js           # Progress tracking
│   │   └── Procmappingutils.js        # Process mapping utilities
│   │
│   └── process-completion/            # Process completion feature
│       ├── index.tsx                  # Process completion table UI
│       └── ProcessCompletion.module.css
│
├── services/                          # Utility services
│   └── api.js                         # Axios API client wrapper
│
├── styles/                            # Global styles
│   └── globals.css                    # Minimal global CSS
│
├── .env.example                       # Environment variable template
├── .gitignore                         # Git ignore patterns
├── package.json                       # Dependencies and scripts
├── tsconfig.json                      # TypeScript configuration
├── next-env.d.ts                      # Next.js TypeScript declarations
└── README.md                          # Basic setup instructions
```

---

## Development Setup

### Prerequisites
- Node.js (compatible with Next.js 14.2.35)
- Access to MSSQL database server
- npm or yarn package manager

### Installation

```bash
# Install dependencies
npm install

# Create .env file from example
cp .env.example .env

# Edit .env with your database credentials
# DB_USER, DB_PW, DB_HOST, DB_PORT, DB_NAME
```

### Running the Application

```bash
# Development mode (port 3000)
npm run dev

# Production build
npm run build

# Production mode (port 3000)
npm start
```

### Environment Variables

Required in `.env` (server-side only):
```bash
DB_USER=your_username        # MSSQL username
DB_PW=your_password          # MSSQL password
DB_HOST=server_host          # Server/host (supports instance: host\instance)
DB_PORT=1433                 # MSSQL port (default: 1433)
DB_NAME=database_name        # Database name
```

Optional:
```bash
NEXT_PUBLIC_API_BASE=/       # Frontend API base URL (defaults to /)
NODE_ENV=development         # development | production
```

**Note:** Variables prefixed with `NEXT_PUBLIC_` are available in the browser. All other variables are server-side only.

---

## Code Conventions & Patterns

### File Naming
- **Pages:** `PascalCase.js` or `kebab-case.js` (mixed usage in codebase)
- **Components:** `PascalCase.js`
- **API routes:** `kebab-case.ts` or `PascalCase.ts` (mixed)
- **Utilities:** `camelCase.js` or `PascalCase.js`

### Component Patterns

**Functional Components with Hooks:**
```javascript
import { useState, useEffect, useMemo } from 'react';

export default function ComponentName() {
  const [state, setState] = useState(initialValue);

  useEffect(() => {
    // Side effects (data fetching, subscriptions)
    return () => {
      // Cleanup
    };
  }, [dependencies]);

  const computed = useMemo(() => {
    // Expensive calculations
  }, [dependencies]);

  return (
    <div>
      {/* JSX */}
    </div>
  );
}
```

### Styling Approaches

The codebase uses **three different styling methods**:

1. **Inline Styles (Most Common)**
   - Used in: `flow.js`, `track-v2.js`, `block.js`
   - JavaScript objects with camelCase properties
   - Dynamic calculations based on viewport/container width

2. **CSS Modules**
   - Used in: `process-completion/ProcessCompletion.module.css`
   - Scoped styles, imported as objects
   - Usage: `className={styles.className}`

3. **Tailwind CSS**
   - Used in: `Productiondashboard.js`
   - Utility classes for responsive design
   - Example: `className="bg-white p-4 rounded-lg shadow"`

**When to use each:**
- Use **inline styles** for dynamic, component-specific styling
- Use **CSS Modules** for complex, scoped component styles
- Use **Tailwind** for rapid prototyping and utility-based layouts

### State Management

**No Redux or Context API** - Uses local component state with React hooks:
- `useState` - Component state
- `useEffect` - Side effects, data fetching, timers
- `useMemo` - Memoize expensive calculations
- `useRef` - Persistent references (timers, abort controllers)

### Data Fetching Patterns

**1. Using the API Client (`services/api.js`):**
```javascript
import { get, post } from '../services/api';

// GET request
const response = await get('/endpoint', { param: 'value' });

// POST request
const response = await post('/endpoint', { body: 'data' });
```

**2. Using Fetch API (Direct):**
```javascript
const response = await fetch('/api/endpoint', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});
const result = await response.json();
```

**3. Auto-Refresh Pattern:**
```javascript
useEffect(() => {
  let timer;

  async function fetchData() {
    try {
      const data = await fetch('/api/endpoint');
      setState(data);
    } finally {
      // Schedule next refresh
      timer = setTimeout(fetchData, 60000); // 60 seconds
    }
  }

  fetchData();

  return () => clearTimeout(timer);
}, []);
```

**4. Polling with Visibility Check:**
```javascript
useEffect(() => {
  async function poll() {
    if (document.hidden) {
      // Don't fetch when tab is hidden
      setTimeout(poll, 60000);
      return;
    }

    const data = await fetchData();
    setState(data);
    setTimeout(poll, 60000);
  }

  poll();
}, []);
```

---

## API Routes Architecture

### Database Connection Pattern

All API routes follow this pattern (`pages/api/live-grid.ts` example):

```typescript
import sql from 'mssql';

// Cached connection pool
let cachedPool = null;

async function getPool() {
  if (cachedPool) return cachedPool;

  const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PW,
    server: parsedHost,
    port: parsedPort,
    database: process.env.DB_NAME,
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
  };

  cachedPool = await sql.connect(config);
  return cachedPool;
}

export default async function handler(req, res) {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('param', sql.NVarChar, value)
      .execute('StoredProcedureName');

    res.status(200).json({
      success: true,
      data: result.recordset,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
}
```

### Key API Endpoints

| Route | Method | Purpose | Database Call |
|-------|--------|---------|---------------|
| `/api/ping` | GET | Health check | None |
| `/api/live-grid?factUnit=2` | GET | Real-time production status | `evdm_TPDPOPLiveWorkStatusQuery` SP |
| `/api/liveAT?factUnit=2` | GET | Live grid (AT variant) | `evdm_TPDPOPLiveWorkStatusQueryAT` SP |
| `/api/today-grid?factUnit=2` | GET | Today's work grid | `evdm_TPDPOPDailyWorkProcDailyWorkingQuery` SP |
| `/api/TodatAT?factUnit=2` | GET | Today's AT data | Similar SP |
| `/api/ProgressInOut` | GET | Progress input/output | T-SQL query |
| `/api/process-completion` | POST | Process completion status | POST endpoint |

### XML-Based Stored Procedure Calls

Some endpoints use XML parameter building:

```javascript
const xmlInput = `
  <ROOT>
    <DataBlock1>
      <WorkingCol>
        <factUnit>${factUnit}</factUnit>
      </WorkingCol>
    </DataBlock1>
  </ROOT>
`;

const result = await pool.request()
  .input('xmlDocument', sql.NVarChar(sql.MAX), xmlInput)
  .input('xmlFlags', sql.Int, 2)
  .execute('evdm_TPDPOPLiveWorkStatusQuery');
```

### Error Handling in API Routes

**Standard Error Response Pattern:**
```javascript
try {
  // API logic
} catch (err) {
  console.error('Error:', err);

  // Connection refused
  if (err.code === 'ECONNREFUSED') {
    return res.status(503).json({
      success: false,
      error: 'Database connection refused',
    });
  }

  // Other errors
  return res.status(500).json({
    success: false,
    error: process.env.NODE_ENV === 'development'
      ? err.message
      : 'Internal server error',
  });
}
```

---

## Key Features & Implementation Patterns

### 1. Auto-Rotating Monitor (track-v2.js)

**Purpose:** Display production plans rotating every 5 seconds, with full data refresh every 60 seconds.

**Key Features:**
- Split view: Left sidebar (13% width) + Right content (87%)
- Auto-rotation through production plans (pairs at a time)
- Real-time progress calculation
- Manual selection cancels auto-rotation temporarily
- Responsive scaling with CSS transform

**Implementation Pattern:**
```javascript
const ROTATE_SEC = 5;   // Rotate every 5 seconds
const RELOAD_SEC = 60;  // Full refresh every 60 seconds

useEffect(() => {
  loadPlans();          // Initial load
  scheduleReload();     // Schedule periodic refresh

  return () => clearTimers();
}, []);

// Auto-rotation
function scheduleNext() {
  clearTimeout(nextTimerRef.current);
  nextTimerRef.current = setTimeout(() => {
    const next = (currentPair + 1) % totalPairs;
    showPairAt(next);
  }, ROTATE_SEC * 1000);
}

// Manual selection
function handleClick(index) {
  clearTimers();        // Stop auto-rotation
  showPairAt(index);
  rescheduleNext();     // Resume rotation
}
```

### 2. Process Flow Visualization (flow.js)

**Purpose:** SVG-based process flow diagram showing production stages.

**Key Features:**
- Dynamic node creation from backend data
- Inter-row linking with arrows
- Color coding (green for specific processes, white for others)
- Click to select nodes
- Responsive SVG scaling

**Node Layout:**
```javascript
const nodeWidth = 150;
const nodeHeight = 60;
const rowHeight = 100;
const colGap = 200;

// Position calculation
const x = colIndex * (nodeWidth + colGap) + offsetX;
const y = rowIndex * rowHeight;
```

### 3. Production Dashboard (Productiondashboard.js)

**Purpose:** Multi-view analytics dashboard with charts.

**Views:**
1. **Overview** - KPIs, product distribution pie chart, process bar chart
2. **Products** - Lead time analysis, efficiency by product
3. **Processes** - Process-specific analysis
4. **Efficiency** - Input hours vs working days
5. **Bottleneck** - Problem process identification
6. **Timeline** - Daily progress trends

**Data Aggregation Pattern:**
```javascript
const productStats = useMemo(() => {
  const stats = {};

  rawData.forEach(row => {
    if (!stats[row.ItemSName]) {
      stats[row.ItemSName] = {
        count: 0,
        totalHours: 0,
        // ... more metrics
      };
    }
    stats[row.ItemSName].count++;
    stats[row.ItemSName].totalHours += row.ProcInputHours;
  });

  return Object.entries(stats).map(([name, data]) => ({
    name,
    ...data,
  }));
}, [rawData]);
```

### 4. Progress Calculation

**Pattern used in track-v2.js:**

```javascript
// Concurrent progress calculation for multiple plans
async function precomputeProgress(plans) {
  const promises = [];
  const concurrency = 4; // Limit concurrent requests

  for (let i = 0; i < plans.length; i += concurrency) {
    const batch = plans.slice(i, i + concurrency);
    const batchPromises = batch.map(async (plan) => {
      try {
        const rows = await fetchProcessSummary(plan);
        const progress = calculateProgress(rows);
        return { ...plan, progress };
      } catch (err) {
        return { ...plan, progress: null };
      }
    });

    const results = await Promise.all(batchPromises);
    promises.push(...results);
  }

  return promises;
}

function calculateProgress(rows) {
  let totalProcs = 0;
  let completedProcs = 0;

  rows.forEach(row => {
    for (let i = 1; i <= 5; i++) {
      const proc = row[`proc${i}`];
      const work = row[`work${i}`];

      if (proc && proc.trim()) {
        totalProcs++;
        if (work && (work.includes('완료') || /\d+/.test(work))) {
          completedProcs++;
        }
      }
    }
  });

  return totalProcs > 0 ? Math.round((completedProcs / totalProcs) * 100) : 0;
}
```

### 5. Status Indicators

**Status Determination Pattern:**
```javascript
function getStatusStyle(workText) {
  if (!workText || workText.trim() === '') {
    return { bg: '#E0E0E0', text: '미진행' }; // Pending - Gray
  }
  if (workText.includes('완료')) {
    return { bg: '#C8E6C9', text: '완료' };    // Complete - Green
  }
  if (workText.includes('시간') || /\d+/.test(workText)) {
    return { bg: '#90CAF9', text: '작업중' };  // In Progress - Blue
  }
  return { bg: '#FFF9C4', text: '기타' };      // Other - Yellow
}
```

---

## Database Architecture

### Connection Details
- **Type:** Microsoft SQL Server (MSSQL)
- **Driver:** `mssql` npm package
- **Connection Pooling:** Enabled (max: 10, min: 0, idle timeout: 30s)
- **SSL:** Disabled (`encrypt: false, trustServerCertificate: true`)

### Stored Procedures

Common stored procedures used:

1. **evdm_TPDPOPLiveWorkStatusQuery**
   - Real-time production status
   - Parameters: factUnit (via XML)
   - Returns: Live work status with hours, working days

2. **evdm_TPDPOPLiveWorkStatusQueryAT**
   - Alternative format for AT
   - Similar to above, different schema

3. **evdm_TPDPOPDailyWorkProcDailyWorkingQuery**
   - Today's work grid data
   - Parameters: factUnit
   - Returns: Daily work progress

### Working Days Calculation

Backend SQL excludes weekends:
```sql
WHERE DATEPART(WEEKDAY, workDate) <= 5  -- Monday to Friday
```

Calculated as: `SUM(work seconds) / 86400` (seconds per day)

---

## Common Development Tasks

### Adding a New Page

1. Create file in `pages/` directory:
```javascript
// pages/new-page.js
export default function NewPage() {
  return (
    <div>
      <h1>New Page</h1>
    </div>
  );
}
```

2. Add navigation link in `pages/index.js`
3. Access at `/new-page`

### Adding a New API Endpoint

1. Create file in `pages/api/` directory:
```javascript
// pages/api/new-endpoint.ts
import sql from 'mssql';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const pool = await getPool(); // Use cached pool pattern
    const result = await pool.request()
      .input('param', sql.NVarChar, req.query.param)
      .execute('StoredProcedureName');

    res.status(200).json({
      success: true,
      data: result.recordset,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
}
```

2. Access at `/api/new-endpoint`

### Adding a New Component

1. Create file in `component/` directory:
```javascript
// component/NewComponent.js
export default function NewComponent({ prop1, prop2 }) {
  return (
    <div style={{ padding: '1rem' }}>
      {/* Component JSX */}
    </div>
  );
}
```

2. Import and use in pages:
```javascript
import NewComponent from '../component/NewComponent';

export default function Page() {
  return <NewComponent prop1="value" />;
}
```

### Fetching Data from API

**Pattern 1: Simple Fetch**
```javascript
const [data, setData] = useState([]);
const [loading, setLoading] = useState(true);

useEffect(() => {
  async function fetchData() {
    try {
      const response = await fetch('/api/endpoint?param=value');
      const result = await response.json();
      setData(result.data);
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }

  fetchData();
}, []);
```

**Pattern 2: With Auto-Refresh**
```javascript
useEffect(() => {
  let timer;

  async function fetchAndSchedule() {
    if (document.hidden) {
      timer = setTimeout(fetchAndSchedule, 60000);
      return;
    }

    try {
      const response = await fetch('/api/endpoint');
      const result = await response.json();
      setData(result.data);
    } catch (err) {
      console.error('Error:', err);
    }

    timer = setTimeout(fetchAndSchedule, 60000);
  }

  fetchAndSchedule();

  return () => clearTimeout(timer);
}, []);
```

### Adding Charts with Recharts

```javascript
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

const chartData = [
  { name: 'Process A', hours: 120 },
  { name: 'Process B', hours: 98 },
];

<BarChart width={600} height={300} data={chartData}>
  <CartesianGrid strokeDasharray="3 3" />
  <XAxis dataKey="name" />
  <YAxis />
  <Tooltip />
  <Legend />
  <Bar dataKey="hours" fill="#8884d8" />
</BarChart>
```

---

## Performance Optimization Guidelines

### 1. Memoization
Use `useMemo` for expensive calculations:
```javascript
const processedData = useMemo(() => {
  return rawData.map(item => ({
    ...item,
    calculated: expensiveCalculation(item),
  }));
}, [rawData]);
```

### 2. Concurrent Request Limiting
Limit parallel API requests to prevent server overload:
```javascript
async function fetchInBatches(items, batchSize = 4) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(item => fetchData(item))
    );
    results.push(...batchResults);
  }
  return results;
}
```

### 3. Request Cancellation
Use AbortController for fetch requests:
```javascript
useEffect(() => {
  const controller = new AbortController();

  async function fetchData() {
    try {
      const response = await fetch('/api/endpoint', {
        signal: controller.signal,
      });
      const data = await response.json();
      setData(data);
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error(err);
    }
  }

  fetchData();

  return () => controller.abort();
}, [dependency]);
```

### 4. Visibility-Based Polling
Don't fetch data when tab is hidden:
```javascript
if (document.hidden) {
  // Skip fetch, reschedule
  setTimeout(poll, 60000);
  return;
}
```

### 5. CSS Transform for Scaling
Use GPU-accelerated transforms instead of width/height:
```javascript
// Good - GPU accelerated
<div style={{ transform: `scale(${scaleFactor})` }}>

// Avoid - triggers layout reflow
<div style={{ width: calculatedWidth, height: calculatedHeight }}>
```

---

## Testing & Quality Assurance

### Current State
- **No automated tests** are present in the codebase
- Testing is currently manual

### Recommended Testing Approach

**If adding tests, use:**
- **Jest** - Unit testing framework
- **React Testing Library** - Component testing
- **MSW (Mock Service Worker)** - API mocking

**Test Structure:**
```javascript
// __tests__/component.test.js
import { render, screen } from '@testing-library/react';
import Component from '../component/Component';

describe('Component', () => {
  it('renders correctly', () => {
    render(<Component />);
    expect(screen.getByText('Expected Text')).toBeInTheDocument();
  });
});
```

---

## Deployment

### Build Process
```bash
# Create optimized production build
npm run build

# Outputs to .next/ directory
# Static files generated for optimized delivery
```

### Production Server
```bash
# Start production server on port 3000
npm start

# Or with PM2 for process management
pm2 start npm --name "pop-mon-frontend" -- start
```

### Environment Setup
Ensure `.env` file is present with all required database credentials before starting.

---

## Common Pitfalls & Gotchas

### 1. Database Connection Issues

**Problem:** Connection pool exhaustion or timeouts

**Solution:**
- Use cached pool pattern (don't create new pools per request)
- Set appropriate pool limits (max: 10, min: 0)
- Set idle timeout (30s recommended)

### 2. Mixed JavaScript/TypeScript

**Problem:** Some files are `.js`, some are `.ts`/`.tsx`

**Convention:**
- API routes can be either `.ts` or `.js`
- Pages are mostly `.js` with some `.tsx`
- TypeScript is in loose mode (`strict: false`)
- Be consistent within a feature area

### 3. Styling Inconsistency

**Problem:** Three different styling approaches in codebase

**Guideline:**
- Use **inline styles** for dynamic/calculation-based styling
- Use **CSS Modules** for complex component-specific styles
- Use **Tailwind** for utility-based layouts and rapid prototyping
- Don't mix approaches within the same component

### 4. Auto-Refresh Memory Leaks

**Problem:** Timers not cleaned up on unmount

**Solution:**
Always clean up timers in useEffect:
```javascript
useEffect(() => {
  const timer = setTimeout(...);
  return () => clearTimeout(timer);
}, []);
```

### 5. Korean Text Encoding

**Problem:** Korean characters (한글) used throughout the codebase

**Important:**
- Files must be UTF-8 encoded
- Database must support Korean collation
- API responses handle Korean properly
- Common terms:
  - `완료` = Complete
  - `작업중` = In Progress
  - `미진행` = Not Started

### 6. Port Configuration

**Problem:** Default port is 3000 (hardcoded in package.json)

**Note:** If port 3000 is in use, modify package.json scripts:
```json
"scripts": {
  "dev": "next dev -p 3001",
  "start": "next start -p 3001"
}
```

### 7. Host\Instance vs Host:Port

**Problem:** MSSQL supports both `host\instance` and `host:port` formats

**Solution:** API routes parse `DB_HOST` to detect format:
```javascript
const host = process.env.DB_HOST;
if (host.includes('\\')) {
  // Named instance: server\instance
  parsedHost = host;
  parsedPort = undefined;
} else {
  // Host with port: server:port
  [parsedHost, parsedPort] = host.split(':');
}
```

---

## AI Assistant Guidelines

### When Making Changes

1. **Always read files before editing**
   - Understand existing patterns
   - Match coding style (inline styles vs CSS modules vs Tailwind)
   - Follow existing naming conventions

2. **Database changes**
   - API routes must use connection pool pattern
   - Always handle errors with appropriate HTTP status codes
   - Use parameterized queries or stored procedures (never string concatenation)
   - Test connection with `/api/ping` endpoint

3. **State management**
   - Use local component state (useState)
   - Use useMemo for expensive calculations
   - Clean up timers and subscriptions in useEffect return
   - Don't introduce Redux unless explicitly requested

4. **Styling**
   - Match the existing approach in the file you're editing
   - For new features, prefer Tailwind CSS for consistency
   - Keep responsive design in mind (mobile-friendly)

5. **API patterns**
   - Follow RESTful conventions where possible
   - Return consistent response format: `{ success: boolean, data: any }`
   - Use appropriate HTTP status codes (200, 400, 405, 500, 503)
   - Log errors to console for debugging

### Code Review Checklist

Before submitting changes, verify:

- [ ] No console.log statements left (unless for error logging)
- [ ] All useEffect hooks have cleanup functions
- [ ] API routes use cached connection pool
- [ ] Errors are properly handled and logged
- [ ] Korean text displays correctly (UTF-8 encoding)
- [ ] Responsive design works on different screen sizes
- [ ] Auto-refresh intervals are appropriate (not too frequent)
- [ ] No hardcoded credentials or sensitive data
- [ ] TypeScript errors resolved (if using .ts/.tsx files)
- [ ] Package.json updated if new dependencies added

### Understanding the Domain

**Key Concepts:**
- **ProdPlanSeq** - Production plan sequence (unique identifier)
- **ModelSeq** - Model sequence
- **SerialNo** - Serial number
- **FactUnit** - Factory unit (typically 2)
- **ProcType** - Process type
- **SpecSeq** - Specification sequence
- **WorkingEndDate** - Working end date

**Production Statuses:**
- `완료` - Completed
- `작업중` - In progress (contains time info or "시간")
- `미진행` - Not started (empty work field)

**Data Flow:**
```
MSSQL Database → Stored Procedure → API Route →
Frontend Fetch → State → Component Render
```

---

## Additional Resources

### Important Files to Review

1. **pages/index.js** - Navigation hub, shows all available routes
2. **pages/api/live-grid.ts** - Reference API implementation
3. **pages/track-v2.js** - Advanced monitoring pattern
4. **services/api.js** - HTTP client wrapper
5. **.env.example** - Required environment variables

### Useful Commands

```bash
# Check for TypeScript errors (without strict mode)
npx tsc --noEmit

# Find all TODO comments
grep -r "TODO" pages/ component/

# List all API routes
ls -la pages/api/

# Check package vulnerabilities
npm audit

# Update dependencies (be careful with major versions)
npm outdated
```

### File Size & Complexity

- **Largest files:** `track-v2.js`, `Productiondashboard.js`, API routes
- **Most complex:** Auto-rotation logic, progress calculations
- **Entry points:** `pages/index.js`, `pages/_app.js`

---

## Version History

- **v0.1.0** - Initial release
- Current Next.js version: 14.2.35
- Current React version: 18.2.0

---

## Questions & Support

For issues or questions:
1. Check console for error messages
2. Verify database connection (use `/api/ping`)
3. Check `.env` file configuration
4. Review this CLAUDE.md file for patterns and conventions

---

**Last Updated:** 2026-01-23
**Maintained By:** Development Team
**Purpose:** Guide for AI assistants working with POP_MON Frontend codebase
