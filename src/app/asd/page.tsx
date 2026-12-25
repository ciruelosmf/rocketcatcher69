"use client"
import React, { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Text3D, OrbitControls, RoundedBox, Plane } from '@react-three/drei';
import * as THREE from 'three';

// Product Card Component
const ProductCard = ({ position = [0, 0, 0] }: { position?: [number, number, number] }) => {
  const cardRef = useRef<THREE.Group>(null!);
  
  // Subtle floating animation
  useFrame((state) => {
    if (cardRef.current) {
      cardRef.current.position.y = position[1] + Math.sin(state.clock.elapsedTime) * 0.1;
    }
  });

  return (
    <group ref={cardRef} position={position}>
      {/* Card Background */}
      <RoundedBox
        args={[4, 5, 0.1]}
        radius={0.15}
        smoothness={4}
        position={[0, 0, 0]}
      >
        <meshPhongMaterial color="#ffffff" />
      </RoundedBox>

      {/* Product Image Placeholder */}
      <RoundedBox
        args={[3.5, 2, 0.05]}
        radius={0.1}
        smoothness={4}
        position={[0, 1.2, 0.06]}
      >
        <meshPhongMaterial color="#f0f0f0" />
      </RoundedBox>

      {/* Image Icon/Placeholder */}
      <RoundedBox
        args={[1, 1, 0.02]}
        radius={0.05}
        smoothness={4}
        position={[0, 1.2, 0.08]}
      >
        <meshPhongMaterial color="#e0e0e0" />
      </RoundedBox>

      {/* Product Title */}
      <Suspense fallback={null}>
        <Text3D
          font="/fonts/helvetiker_regular.typeface.json"
          size={0.3}
          height={0.02}
          curveSegments={12}
          bevelEnabled
          bevelThickness={0.005}
          bevelSize={0.01}
          position={[-1.5, 0, 0.06]}
        >
          Premium Headphones
          <meshPhongMaterial color="#333333" />
        </Text3D>
      </Suspense>

      {/* Product Description */}
      <Suspense fallback={null}>
        <Text3D
          font="/fonts/helvetiker_regular.typeface.json"
          size={0.15}
          height={0.01}
          curveSegments={8}
          bevelEnabled={false}
          position={[-1.5, -0.5, 1.06]}
        >
          High-quality wireless headphones{'\n'}with noise cancellation and{'\n'}premium sound quality.
          <meshPhongMaterial color="#333333" />
        </Text3D>
      </Suspense>

      {/* Price */}
      <Suspense fallback={null}>
        <Text3D
          font="/fonts/helvetiker_regular.typeface.json"
          size={0.25}
          height={0.02}
          curveSegments={12}
          bevelEnabled
          bevelThickness={0.005}
          bevelSize={0.01}
          position={[-1.5, -1.3, 0.06]}
        >
          $199.99
          <meshPhongMaterial color="#2563eb" />
        </Text3D>
      </Suspense>

      {/* Buy Button */}
      <RoundedBox
        args={[1.5, 0.4, 0.05]}
        radius={0.05}
        smoothness={4}
        position={[0.8, -1.3, 0.06]}
      >
        <meshPhongMaterial color="#2563eb" />
      </RoundedBox>

      {/* Button Text */}
      <Suspense fallback={null}>
        <Text3D
          font="/fonts/helvetiker_regular.typeface.json"
          size={0.12}
          height={0.01}
          curveSegments={8}
          bevelEnabled={false}
          position={[0.4, -1.35, 0.08]}
        >
          Add to Cart
          <meshPhongMaterial color="#ffffff" />
        </Text3D>
      </Suspense>

      {/* Card Shadow */}
      <Plane
        args={[4.2, 5.2]}
        position={[0.1, -0.1, -0.05]}
        rotation={[0, 0, 0]}
      >
        <meshBasicMaterial color="#000000" opacity={0.1} transparent />
      </Plane>
    </group>
  );
};

// Additional Product Cards
const ProductGrid = () => {
  return (
    <>
      <ProductCard position={[-5, 0, 0]} />
      <ProductCard position={[0, 0, 0]} />
      <ProductCard position={[5, 0, 0]} />
    </>
  );
};

// Main Scene Component
const ThreeJSProductSite = () => {
  return (
    <div style={{ width: '100vw', height: '100vh', backgroundColor: '#f8fafc' }}>
      <Canvas 
        style={{ width: '100%', height: '100%' }} 
        camera={{ position: [0, 0, 10], fov: 50 }}
      >
        <color attach="background" args={['#f8fafc']} />
        
        {/* Lighting setup for a clean, flat look */}
        <ambientLight intensity={0.6} />
        <directionalLight 
          position={[5, 5, 5]} 
          intensity={0.8} 
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
        />
        <directionalLight 
          position={[-5, 5, 5]} 
          intensity={0.4} 
        />

        <Suspense fallback={null}>
          <ProductGrid />
        </Suspense>

        <OrbitControls 
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          maxDistance={20}
          minDistance={5}
        />
      </Canvas>
      
      {/* Optional overlay UI */}
      <div style={{
        position: 'absolute',
        top: '20px',
        left: '20px',
        color: '#333',
        fontSize: '24px',
        fontWeight: 'bold',
        zIndex: 1000
      }}>
        3D Product Showcase
      </div>
    </div>
  );
};

export default ThreeJSProductSite;