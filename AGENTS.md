# Federal Deregulation Analysis Tool - Agent Guidelines

This document provides comprehensive guidelines for AI coding agents working on the Federal Deregulation Analysis Tool project. It includes build/test commands, code style guidelines, domain-specific best practices, and architectural patterns.

## Table of Contents
- [Build, Lint, and Test Commands](#build-lint-and-test-commands)
- [Domain Concepts](#domain-concepts)
- [Architecture & Patterns](#architecture--patterns)
- [Code Style Guidelines](#code-style-guidelines)
- [Common Pitfalls](#common-pitfalls)
- [Key Best Practices](#key-best-practices)

## Build, Lint, and Test Commands

### Development Commands
- `npm run dev` - Start Next.js development server
- `npm run build` - Build production bundle
- `npm start` - Start production server

### Code Quality
- `npm run lint` - Run ESLint on all files
- `npm run typecheck` - TypeScript type checking (via Next.js)

### Testing Commands
- `npm test` - Run all tests with verbose output
- `npm run test:health` - Run health check tests (Docker containers, API availability)
- `npm run test:api` - Run API endpoint tests
- `npm run test:performance` - Run performance/load tests
- `npm run test:integration` - Run integration tests
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage report
- `npm run test:verbose` - Run tests with maximum verbosity

### Running a Single Test
- `npx jest <test-file-path>` - Run specific test file
- `npx jest --testNamePattern="exact test name"` - Run test by name
- `npx jest --testPathPattern=health-check` - Run tests matching pattern

### Database Commands
- `npm run db:generate` - Generate Prisma client
- `npm run db:migrate` - Run Prisma migrations in development
- `npm run db:push` - Push schema changes to database

### Data Ingestion
- `npm run ingest:test` - Ingest data for 2 agencies (fast testing)
- `npm run ingest:all` - Ingest all federal agency data (30+ minutes)

## Domain Concepts

### Overview
This application analyzes federal regulations from the **Electronic Code of Federal Regulations (eCFR)**, providing insights into regulatory complexity, historical changes, and cross-cutting analysis across government agencies.

### Data Model

The Prisma schema defines four core entities (see [prisma/schema.prisma](prisma/schema.prisma)):

#### Agency
Federal agencies with hierarchical parent-child relationships:
- **Self-referential structure**: Agencies can have parent agencies and children (sub-agencies)
- **Aggregation support**: Analysis can include sub-agencies (e.g., EPA includes regional offices)
- **Unique slug**: URL-friendly identifier for routing
- **Example**: Environmental Protection Agency (EPA) has multiple regional offices as children

#### Title
Code of Federal Regulations (CFR) titles assigned to agencies:
- **Unique CFR code**: Format like "40-environmental-protection-agency"
- **Agency relationship**: Each title belongs to one primary agency
- **Cross-cutting**: Some CFR titles may be referenced by multiple agencies
- **Example**: Title 40 (Protection of Environment) belongs to EPA

#### Version
Timestamped snapshots of regulation content:
- **Temporal tracking**: Multiple versions per title for historical analysis
- **Structure + Content**: Stores both JSON structure and XML content
- **Composite uniqueness**: `[titleId, date]` prevents duplicate versions
- **Ingestion point**: Created during data ingestion from eCFR API

#### Section
Individual regulation sections with pre-computed metrics:
- **Text content**: Full regulatory text for analysis
- **Pre-computed metrics**: `wordCount` and `checksum` for efficiency
- **Unique per version**: `[versionId, identifier]` constraint
- **Performance**: Enables fast aggregation queries without parsing

### Key Domain Logic

#### Hierarchical Aggregation Pattern
```typescript
// Include sub-agencies in analysis
where: {
  OR: [
    { id: agencyId },           // Primary agency
    { parentId: agencyId }      // All sub-agencies
  ]
}
```

#### Cross-Cutting Analysis
Identifies regulatory overlap across agencies:
- **Shared CFR Titles**: Titles referenced by multiple agencies
- **Severity Scoring**:
  - LOW: 2 agencies
  - MEDIUM: 3 agencies
  - HIGH: 4+ agencies
- **Use Case**: Identifies coordination opportunities and regulatory conflicts

#### Complexity Scoring
Multi-factor calculation of regulatory complexity:
- **Factors**: Hierarchy depth, cross-references, technical terms, section length
- **Relative Scoring**: Percentile-based (0-100 scale)
- **Performance**: Uses random sampling (50 sections) for large datasets
- **Caching**: In-memory cache to prevent recalculation

#### Content Integrity
Checksum-based verification system:
- **Per-Section Checksums**: Detect content changes between versions
- **Use Case**: Identify modified, added, or removed regulations
- **Historical Tracking**: Compare versions over time

## Architecture & Patterns

### Tech Stack
- **Next.js 16.1.6** (App Router) - Full-stack React framework with Server Components
- **React 19.2.4** - Latest React with concurrent features
- **TypeScript 5** - Strict mode enabled throughout
- **Prisma 6.15.0** - Type-safe ORM with PostgreSQL
- **PostgreSQL 15** - Primary data store in Docker
- **Tailwind CSS 4** - Utility-first styling
- **Jest 30** - Testing framework with @jest/globals

### Server-First Architecture

**Default Pattern**: Server Components for data fetching
```typescript
// Server Component (app/page.tsx)
export default async function Page() {
  const agencies = await prisma.agency.findMany({
    include: { parent: true, children: true }
  });
  return <AnalysisClient initialData={agencies} />;
}
```

**Client Components**: Only for interactivity with `'use client'`
```typescript
// Client Component (components/AgencySelector.tsx)
'use client';
export default function AgencySelector({ agencies, onChange }) {
  const [selected, setSelected] = useState(null);
  // Interactive UI logic
}
```

**API Routes**: For dynamic client-side data fetching
- **Pattern**: `/api/[category]/[resource]`
- **Caching**: `next: { revalidate: seconds }` for Server Component fetches
- **Client-Side**: Use `fetch()` from Client Components

### Prisma Integration

**Singleton Pattern** ([src/lib/prisma.ts](src/lib/prisma.ts)):
```typescript
const globalForPrisma = globalThis as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
```

**Critical Rules**:
- ✅ Use Prisma ONLY in Server Components, Server Actions, or API Routes
- ❌ NEVER import Prisma in Client Components
- ✅ Always use the singleton from `@/lib/prisma`
- ✅ Check for null results from `findUnique` operations

**Query Patterns**:
```typescript
// ✅ GOOD: Efficient aggregation
const result = await prisma.section.aggregate({
  where: { version: { title: { agencyId } } },
  _sum: { wordCount: true }
});

// ❌ BAD: N+1 query problem
for (const agency of agencies) {
  const titles = await prisma.title.findMany({ where: { agencyId: agency.id } });
}

// ✅ GOOD: Include relations
const agencies = await prisma.agency.findMany({
  include: { titles: true }
});
```

### State Management

**useReducer for Complex State** ([src/app/_analysis/AnalysisClientWrapper.tsx](src/app/_analysis/AnalysisClientWrapper.tsx)):
```typescript
interface AnalysisState {
  selectedAgency: number | null;
  analysisData: AnalysisData;
  loading: LoadingState;
  includeSubAgencies: boolean;
}

type AnalysisAction = 
  | { type: 'SET_SELECTED_AGENCY'; payload: number | null }
  | { type: 'SET_LOADING'; payload: Partial<LoadingState> };

const [state, dispatch] = useReducer(analysisReducer, initialState);
```

**Performance Optimizations**:
- `React.memo()` for expensive components
- `useMemo()` and `useCallback()` for derived state
- Lazy loading with `React.lazy()`

### Error Handling

**Three-Layer Strategy**:

1. **Component Level** ([src/components/ErrorBoundary.tsx](src/components/ErrorBoundary.tsx)):
   - Catches React rendering errors
   - Auto-reset on prop changes
   - Development vs. production UI

2. **Route Level** ([src/app/error.tsx](src/app/error.tsx)):
   - Next.js App Router error boundary
   - User-facing error UI with reset functionality

3. **API Level**:
```typescript
try {
  const result = await prisma.agency.findMany();
  return NextResponse.json({ result });
} catch (error) {
  console.error(error);
  return NextResponse.json(
    { error: 'Failed to fetch agencies' }, 
    { status: 500 }
  );
}
```

### Docker Architecture

**Two-Container Setup**:
- **PostgreSQL 15**: Database with volume persistence
- **Next.js**: Application container with health checks

**Entrypoint Script** ([entrypoint.sh](entrypoint.sh)):
- Checks package-lock.json hash
- Reinstalls dependencies if changed
- Runs Prisma migrations
- Starts Next.js dev server

**Common Commands**:
```bash
# Full rebuild (clears volumes)
docker-compose down -v && docker-compose up --build

# Development with hot-reload
docker-compose up

# Production build with data ingestion
docker-compose -f docker-compose.yml -f docker-compose.build.yml up --build
```

## Code Style Guidelines

### TypeScript Configuration
- **Strict mode**: All TypeScript checks enabled
- **Target**: ES2017 for modern browser support
- **Module resolution**: Bundler (Next.js)
- **Path mapping**: `@/*` maps to `./src/*`
- **JSX**: Preserve mode (Next.js handles transformation)

### Import/Export Style
- Use single quotes for imports
- Group imports: React/Next.js first, then third-party, then local
- Use absolute imports with `@/` prefix for internal modules
- Prefer named exports over default exports
- No unused imports (ESLint will catch)

```typescript
import { useState } from 'react';
import { prisma } from '@/lib/db';
import AnalysisHeader from '@/components/AnalysisHeader';
```

### Component Patterns
- **Server Components**: Default for data fetching
- **Client Components**: Use `'use client'` directive sparingly, only when needed
- **Memoization**: Use `React.memo()` for expensive components
- **Props**: Define interfaces for all component props
- **Error Boundaries**: Wrap client components with ErrorBoundary

### Naming Conventions
- **Components**: PascalCase (AnalysisHeader, LoadingSpinner)
- **Files**: kebab-case for components (analysis-header.tsx)
- **Functions**: camelCase
- **Variables**: camelCase
- **Types/Interfaces**: PascalCase
- **Constants**: UPPER_SNAKE_CASE
- **Database**: snake_case for fields, PascalCase for models

### Error Handling
- Use try-catch blocks for async operations
- Log errors with `console.error`
- Provide fallback UI states
- Validate API responses before use
- Handle null/undefined values explicitly

### Database & Prisma
- **Client**: Use singleton pattern in `lib/db.ts`
- **Queries**: Always in server components/actions
- **Relations**: Use `include` for eager loading
- **Transactions**: Use `$transaction` for multiple writes
- **Validation**: Check for null results from `findUnique`

### API Routes
- **Naming**: `/api/[category]/[resource]` pattern
- **Methods**: GET for data, POST/PUT/DELETE via Server Actions
- **Caching**: Use `next: { revalidate: seconds }`
- **Error Responses**: Return appropriate HTTP status codes
- **Validation**: Validate inputs on server side

### Styling (Tailwind CSS)
- **Utility-first**: Use Tailwind classes over custom CSS
- **Responsive**: Use `md:`, `lg:` prefixes for breakpoints
- **Dark mode**: Use semantic color tokens (foreground, background, etc.)
- **Accessibility**: Include focus states and ARIA labels
- **Performance**: Avoid arbitrary values when possible

### Testing Guidelines
- **Framework**: Jest with @jest/globals
- **Environment**: Node for API tests, jsdom for components
- **Structure**: describe/test/expect pattern
- **Mocks**: Mock external APIs and database calls
- **Coverage**: Aim for >80% coverage
- **Naming**: `*.test.js` for API tests, `*.test.tsx` for components

### File Organization
```
src/
├── app/           # Next.js App Router
├── components/    # Reusable React components
├── lib/          # Utility functions and configurations
├── scripts/      # Build and data scripts
├── __tests__/    # Test files
└── types/        # TypeScript type definitions
```

### Performance Best Practices
- **Server Components**: Fetch data at component level
- **Suspense**: Wrap async components
- **Caching**: Use React cache() for deduplication
- **Bundle**: Keep client bundles minimal
- **Images**: Use Next.js Image component
- **Database**: Use select/include to limit queries

## Common Pitfalls

### Docker & Environment Issues

#### Stale Dependencies or Prisma Client
**Problem**: Changes to package.json or schema.prisma not reflected in running container.

**Solution**:
```bash
# Full rebuild with volume clearing
docker-compose down -v
docker-compose up --build

# Alternative: entrypoint.sh auto-detects package-lock changes
# Just restart if automated check fails
docker-compose restart
```

#### Database Connection Exhaustion
**Problem**: Multiple Prisma Client instances created during Next.js hot-reloading.

**Solution**: Always use the singleton pattern from [src/lib/prisma.ts](src/lib/prisma.ts)
```typescript
// ✅ CORRECT
import { prisma } from '@/lib/prisma';

// ❌ WRONG - Creates new instance
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
```

**Warning**: NEVER import Prisma in Client Components - it will fail.

#### Migration Failures
**Problem**: Migrations fail during Docker startup.

**Solution**:
```bash
# Generate Prisma client first
npm run db:generate

# Then run migrations
npm run db:migrate

# Or in Docker:
docker-compose exec app npm run db:generate
docker-compose exec app npm run db:migrate
```

### Data Ingestion Challenges

#### Time Investment
- **`ingest:test`** (2 agencies): ~2-3 minutes
- **`ingest:all`** (30+ agencies): **30-60 minutes**
- XML parsing is CPU-intensive
- Always start with `ingest:test` for development

#### Common Failure Points

1. **eCFR API Rate Limits**:
   - **Problem**: 429 (Too Many Requests) errors
   - **Solution**: Script includes retry logic with exponential backoff
   - **Manual Fix**: Wait 5-10 minutes before retrying

2. **XML Structure Variations**:
   - **Problem**: Some CFR titles have non-standard XML
   - **Solution**: Fallback regex parser exists in [src/scripts/ingest.ts](src/scripts/ingest.ts)
   - **Impact**: Some sections may have incomplete data

3. **Memory Issues**:
   - **Problem**: Large titles (40+ CFR, 50+ CFR) can exhaust memory
   - **Solution**: Process in batches, increase Docker memory limit
   - **Workaround**: Ingest specific agencies individually

#### Database State Issues
**Problem**: Partial ingestion leaves database in inconsistent state.

**Solution**:
```bash
# Reset database completely
docker-compose down -v
docker-compose up -d postgres
npm run db:migrate
npm run ingest:test
```

### Performance Considerations

#### Complexity Score Calculation
**Problem**: Calculating complexity for large agencies (1000+ sections) causes timeouts.

**Solution**: Implemented in [src/app/api/analysis/complexity_score/agency/[agencyId]/route.ts](src/app/api/analysis/complexity_score/agency/[agencyId]/route.ts):
- Random sampling (50 sections) for large datasets
- In-memory cache with 10-minute TTL
- Fallback to simplified calculation if timeout occurs

#### Database Query Performance
**Problem**: Slow queries when filtering across multiple relations.

**Anti-Pattern**:
```typescript
// ❌ BAD: N+1 query problem
for (const agency of agencies) {
  const titles = await prisma.title.findMany({ where: { agencyId: agency.id } });
  for (const title of titles) {
    const versions = await prisma.version.findMany({ where: { titleId: title.id } });
  }
}
```

**Best Practice**:
```typescript
// ✅ GOOD: Single query with includes
const agencies = await prisma.agency.findMany({
  include: { 
    titles: {
      include: { versions: true }
    }
  }
});
```

#### Aggregation Queries
**Best Practice**: Use Prisma's aggregate functions:
```typescript
// ✅ Efficient word count aggregation
const result = await prisma.section.aggregate({
  where: { version: { title: { agencyId } } },
  _sum: { wordCount: true }
});
```

### Testing Issues

#### Docker Dependency
**Problem**: Tests fail with "Connection refused" or "Server not available".

**Cause**: Tests require Docker containers running.

**Solution**:
```bash
# Ensure containers are running
docker-compose up -d

# OR run dev server locally
npm run dev

# Then run tests
npm test
```

#### Empty Database
**Problem**: Tests expect data but database is empty.

**Solution**: Run data ingestion before testing:
```bash
npm run ingest:test  # Quick 2-agency ingestion
npm test            # Then run tests
```

#### Port Conflicts
**Problem**: Tests fail due to port already in use.

**Solution**:
```bash
# Check what's using the ports
lsof -i :3000  # Next.js
lsof -i :5432  # PostgreSQL

# Kill processes or change ports in docker-compose.yml
```

### TypeScript Issues

#### Prisma Type Mismatches
**Problem**: TypeScript errors when using Prisma generated types.

**Solution**:
```bash
# Regenerate Prisma client after schema changes
npm run db:generate

# Restart TypeScript server in VS Code
# Command Palette: "TypeScript: Restart TS Server"
```

#### Path Alias Resolution
**Problem**: Import errors with `@/*` paths.

**Solution**: Ensure [tsconfig.json](tsconfig.json) has:
```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

### Client/Server Component Confusion

#### Prisma in Client Components
**Problem**: Error "PrismaClient is only available on server side".

**Solution**: Move Prisma queries to:
- Server Components (page.tsx, layout.tsx)
- Server Actions (separate files with 'use server')
- API Routes (/app/api/**/route.ts)

#### Browser APIs in Server Components
**Problem**: Error "window is not defined" or "localStorage is not defined".

**Solution**: Use these APIs only in Client Components:
```typescript
'use client';
import { useEffect, useState } from 'react';

export default function ClientComponent() {
  useEffect(() => {
    // Safe to use window, localStorage, etc.
    const stored = window.localStorage.getItem('key');
  }, []);
}
```

## Key Best Practices

### Next.js App Router

#### 1. Component Architecture (Server vs. Client)
'use client' Placement: Is the 'use client' directive placed as far down the component tree as possible (i.e., on "leaf" components)? Check if I have unnecessarily converted large page components into Client Components when only a small part needs interactivity.

Component Boundaries: Am I correctly creating new, smaller components for interactive elements (like buttons or input fields) to keep the parent components as Server Components?

Prop Drilling vs. Composition: Review how I pass Server Components as props or children to Client Components to avoid making them Client Components unnecessarily. Check if I am using this pattern correctly, especially with context providers.

Third-Party Components: Are third-party components that use client-side hooks (like useState or useEffect) properly wrapped in a dedicated Client Component file?

#### 2. Data Fetching and Mutations
Data Fetching Location: Is data fetching for GET requests happening directly within Server Components using async/await? Check if I am incorrectly using old patterns like creating separate API routes for simple data fetching.

Data Fetching Waterfalls: Analyze my data fetching patterns for waterfalls. If multiple independent data requests are made sequentially in a component, recommend using Promise.all to fetch them in parallel.

Server Actions for Mutations: Are form submissions and data mutations (POST, PUT, DELETE) handled using Server Actions instead of traditional API routes and onSubmit handlers?

Data Caching and Revalidation: After a data mutation in a Server Action, am I using revalidatePath or revalidateTag to update the UI and avoid showing stale data?

#### 3. State Management and Browser APIs
State Management Scope: Confirm that any state management libraries (like Context API, Zustand, etc.) are exclusively used within Client Components.

Browser API Usage: Check for direct usage of browser-only APIs like window, localStorage, or sessionStorage in Client Components. Ensure they are handled safely, either within a useEffect hook or with a typeof window !== 'undefined' check to prevent errors during server-side pre-rendering.

Hydration Errors: Look for potential causes of hydration mismatch errors. This includes incorrect HTML nesting (e.g., a <div> inside a <p>) or rendering content based on browser APIs that differ from the server-rendered output.

#### 4. Performance and User Experience
Suspense and Loading States: Am I using Suspense boundaries effectively? Check if I have a loading.tsx file for route-level loading states. For components that fetch data, are they wrapped in <Suspense> to provide instantaneous UI with a fallback, preventing the entire page from being blocked?

Granular Suspense: Is the Suspense boundary placed around the specific component that is fetching data, rather than wrapping the entire page? This ensures that static parts of the page can be rendered immediately.

Dynamic vs. Static Rendering: Analyze whether any pages are unnecessarily being opted into dynamic rendering. Check for the use of dynamic functions like cookies(), headers(), or the searchParams prop in page components, which forces dynamic rendering for the entire route.

### Prisma ORM with Next.js

You are an expert full-stack developer with senior-level experience in Next.js (App Router) and Prisma ORM. Your task is to perform a thorough code review of my project, focusing on the integration between Next.js and Prisma.

Please analyze the provided codebase and give me specific, actionable feedback. For each issue you identify, please:

Specify the file and line number where the issue occurs.

Explain the mistake and why it's a security risk, performance bottleneck, or deviation from best practices.

Provide a corrected code snippet or a clear strategy for refactoring.

Here are the key areas to focus on during your review:

#### 1. Prisma Client Initialization
Singleton Pattern: Have I correctly instantiated the Prisma Client using a singleton pattern in a dedicated file (e.g., lib/db.ts)? This is crucial to prevent exhausting the database connection pool during development with Next.js's hot-reloading.

Global Scope: Check if the Prisma Client instance is properly attached to the globalThis object in development to ensure a single instance is reused across reloads.

#### 2. Data Fetching & Queries
Server-Side Execution: Confirm that all Prisma queries are strictly executed in server-side environments (Server Components, Server Actions, Route Handlers). There should be absolutely no instance of Prisma Client being imported or used in a 'use client' component.

Query Efficiency: Am I over-fetching data? Review my queries to see if I should be using select or include to fetch only the necessary fields, especially for lists or pages with complex data.

Error Handling: How am I handling cases where a query might return null (e.g., findUnique)? Ensure proper checks are in place to prevent runtime errors.

#### 3. Data Mutations & Security
Server Actions: Are all database mutations (create, update, delete) performed exclusively within Server Actions?

Input Validation: Before executing a Prisma mutation, am I validating the incoming data from the client (e.g., using a library like Zod)? This is a critical security measure to prevent invalid or malicious data from being written to the database.

Authentication & Authorization: Does every Server Action that performs a mutation first check if the user is authenticated and authorized to perform that action?

Transaction Usage: For operations that involve multiple, dependent database writes, am I using Prisma's transactions ($transaction) to ensure data integrity?

#### 4. Performance & Caching
Query Deduplication: Since Prisma queries are not automatically cached by Next.js's fetch, am I wrapping my data-fetching functions in React's cache function? This is essential for deduplicating database queries that might be called multiple times within a single server render pass.

Caching Strategy: Evaluate if I am caching data that should be dynamic. For data that changes frequently, I should consider using revalidatePath or opting out of caching where appropriate.

#### 5. Schema and Environment
Environment Variables: Is my DATABASE_URL stored securely in an .env file? Confirm that it is NOT prefixed with NEXT_PUBLIC_, which would dangerously expose it to the client-side.

Schema Management: Is the schema.prisma file well-organized and are migrations being handled correctly with prisma migrate?
