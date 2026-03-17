# Phase 1 Testing: OCR and Vision AI

## Overview

Comprehensive test suite for Phase 1 OCR and Vision AI integration in KRE General domain.

## Test Files

### 1. KREPDFProcessor.test.ts

Tests OCR integration for scanned PDFs:

- ✅ Standard PDF processing (text > 100 chars)
- ✅ Scanned PDF detection (text < 100 chars)
- ✅ OCR fallback chain activation
- ✅ PDF validation (size, type)

**Key Tests:**
- `processPDF` with sufficient text content
- `processPDF` with low text content (triggers OCR)
- `validatePDF` for file size and type validation

### 2. KREImageProcessor.test.ts

Tests Vision AI integration for images:

- ✅ Enhanced vision analysis
- ✅ Diagram type detection (flowchart, ERD, etc.)
- ✅ UI element extraction (buttons, forms, etc.)
- ✅ Searchable text extraction
- ✅ Image type analysis

**Key Tests:**
- `processImage` with enhanced vision analysis
- `extractSearchableText` for indexing
- `analyzeImageType` for diagram/UI detection
- `validateImage` for file validation

### 3. OCRIntegration.test.ts

Tests OCR fallback chain:

- ✅ Gemini Vision (primary)
- ✅ Tesseract (fallback)
- ✅ DeepSeek (final fallback)
- ✅ Table extraction from OCR text

**Key Tests:**
- `extractText` with Gemini Vision
- `extractText` fallback to Tesseract
- `extractText` fallback to DeepSeek
- Table extraction from markdown

### 4. VisionAIIntegration.test.ts

Tests Vision AI capabilities:

- ✅ Diagram type detection
- ✅ UI element detection
- ✅ Caption generation
- ✅ Tag generation

**Key Tests:**
- `analyzeVision` for diagram detection
- `analyzeVision` for UI elements
- `generateCaption` for descriptive captions
- `generateTags` for image tagging

## Running Tests

```bash
# Run all Phase 1 multimodal tests
npm run test:kre -- tests/kre/multimodal/

# Run specific test file
npm run test:kre -- tests/kre/multimodal/KREPDFProcessor.test.ts

# Run with coverage
npm run test:kre -- --coverage tests/kre/multimodal/
```

## Test Coverage

### OCR Models
- ✅ Gemini Vision API integration
- ✅ Tesseract.js fallback
- ✅ DeepSeek API fallback
- ✅ Table extraction from OCR results

### Vision AI
- ✅ Diagram type detection (flowchart, ERD, sequence, architecture, UML)
- ✅ UI element extraction (buttons, forms, navigation, modals)
- ✅ Caption generation with context
- ✅ Tag generation for searchability

### Integration
- ✅ KREPDFProcessor OCR integration
- ✅ KREImageProcessor vision analysis
- ✅ MultimodalAnswerBuilder integration
- ✅ Error handling and fallbacks

## Expected Results

All tests should pass with:
- ✅ OCR fallback chain working correctly
- ✅ Vision AI detecting diagrams and UI elements
- ✅ Proper error handling for missing API keys
- ✅ Validation working for file types and sizes

## Mocking

Tests use Jest mocks for:
- `@google/generative-ai` (Gemini API)
- `tesseract.js` (Tesseract OCR)
- `pdf-parse` (PDF parsing)
- External API calls (fetch)

## Continuous Integration

These tests are included in the KRE CI pipeline (`.github/workflows/kre-ci.yml`) and run on:
- Pull requests affecting `lib/kre/multimodal/`
- Pushes to `main` branch
