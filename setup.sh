#!/bin/bash

echo "🚀 HallucinationDetect - Setup Script"
echo "======================================"

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js v16+ first."
    exit 1
fi

echo "✓ Node.js version: $(node -v)"

# Setup Backend
echo ""
echo "📦 Setting up backend..."
cd server
npm install
if [ $? -eq 0 ]; then
    echo "✓ Backend dependencies installed"
else
    echo "❌ Backend installation failed"
    exit 1
fi

# Setup Frontend
cd ../client
echo ""
echo "📦 Setting up frontend..."
npm install
if [ $? -eq 0 ]; then
    echo "✓ Frontend dependencies installed"
else
    echo "❌ Frontend installation failed"
    exit 1
fi

# Setup .env
cd ..
if [ ! -f .env ]; then
    cp .env.example .env
    echo ""
    echo "⚠️  Created .env file. Please edit it with your API keys:"
    echo "   nano .env"
else
    echo "✓ .env file already exists"
fi

echo ""
echo "✨ Setup complete!"
echo ""
echo "📖 Next steps:"
echo "   1. Edit .env with your API keys"
echo "   2. Start backend:  cd server && npm run dev"
echo "   3. Start frontend: cd client && npm run dev"
echo "   4. Open http://localhost:5173"
echo ""
echo "📚 For more info, see README.md"
