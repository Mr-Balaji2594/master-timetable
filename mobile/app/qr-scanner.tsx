import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, QrCode, XCircle } from 'lucide-react-native';
import { api, extractApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

interface ScanResult {
  valid: boolean;
  type: string;
  title?: string;
  subtitle?: string;
  message?: string;
}

export default function QrScannerRoute() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (!scanning || verifying) return;
    setScanning(false);
    setVerifying(true);
    try {
      const res = await api.post('/qr/verify', { payload: data });
      setResult({
        valid: Boolean(res.data?.data?.valid),
        type: res.data?.data?.type || 'unknown',
        title: res.data?.data?.title,
        subtitle: res.data?.data?.subtitle,
      });
    } catch (err) {
      setResult({
        valid: false,
        type: 'unknown',
        message: extractApiError(err),
      });
    } finally {
      setVerifying(false);
    }
  };

  if (!permission) {
    return <View className="flex-1 bg-surface" />;
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center bg-surface px-8 gap-4">
        <View className="h-16 w-16 items-center justify-center rounded-2xl bg-brand-light">
          <QrCode size={32} color="#6366f1" />
        </View>
        <Text className="text-xl font-bold text-ink text-center">Camera Access Needed</Text>
        <Text className="text-sm text-muted text-center">
          Allow camera permission to scan employee IDs and issued document QR codes.
        </Text>
        <Button label="Allow Camera" size="lg" className="w-full" onPress={requestPermission} />
        <Button label="Go Back" variant="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-950">
      <View className="flex-row items-center justify-between px-5 pt-12 pb-4 bg-slate-950">
        <Pressable onPress={() => router.back()} className="flex-row items-center gap-1.5">
          <ArrowLeft size={20} color="#ffffff" />
          <Text className="text-sm font-bold text-white">Close</Text>
        </Pressable>
        <Text className="text-base font-bold text-white">QR Scanner</Text>
        <View className="w-12" />
      </View>

      <View className="flex-1 relative">
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={scanning ? handleBarcodeScanned : undefined}
        />

        <View className="absolute inset-0 items-center justify-center pointer-events-none">
          <View className="h-60 w-60 rounded-3xl border-2 border-white/90" />
          <Text className="mt-4 rounded-full bg-black/60 px-4 py-1.5 text-xs font-semibold text-white">
            {verifying ? 'Verifying QR code...' : 'Align QR code inside frame'}
          </Text>
        </View>
      </View>

      {result ? (
        <View className="bg-surface p-5">
          <Card className="gap-2">
            <View className="flex-row items-center gap-2.5">
              {result.valid ? (
                <CheckCircle2 size={24} color="#16a34a" />
              ) : (
                <XCircle size={24} color="#dc2626" />
              )}
              <View className="flex-1">
                <CardTitle>{result.title || (result.valid ? 'Verified' : 'Not Recognized')}</CardTitle>
                <CardDescription>{result.subtitle || result.message}</CardDescription>
              </View>
            </View>
            <Button
              label="Scan Another"
              className="mt-2"
              onPress={() => {
                setResult(null);
                setScanning(true);
              }}
            />
          </Card>
        </View>
      ) : null}
    </View>
  );
}
