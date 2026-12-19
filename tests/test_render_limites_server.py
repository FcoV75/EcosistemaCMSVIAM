"""El motor Flask aplica los límites de plan al iniciar el render."""
import io
import os
import sys
import tempfile
import unittest
import wave

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import server


def wav_bytes(segundos, rate=8000):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"\x00\x00" * int(segundos * rate))
    return buf.getvalue()


class RenderLimitesServerTests(unittest.TestCase):
    def setUp(self):
        self.client = server.app.test_client()
        server.ESTADO_RENDER = {"status": "libre", "detalle": "test"}
        server.RENDER_SESIONES.clear()

    def _sesion_con_audio(self, segundos, imagenes=1):
        sesion = self.client.post("/renderizar/sesion").get_json()
        upload_id = sesion["upload_id"]
        audio = self.client.post(
            "/renderizar/subir",
            data={
                "upload_id": upload_id,
                "campo": "audio",
                "archivo": (io.BytesIO(wav_bytes(segundos)), "voz.wav"),
            },
        )
        self.assertEqual(audio.status_code, 200)
        linea = []
        for i in range(imagenes):
            campo = f"imagen_{i}"
            subida = self.client.post(
                "/renderizar/subir",
                data={
                    "upload_id": upload_id,
                    "campo": campo,
                    "archivo": (io.BytesIO(b"fake-image"), f"{campo}.jpg"),
                },
            )
            self.assertEqual(subida.status_code, 200)
            linea.append({"id": i, "tipo": "imagen", "texto": "", "duracion": 5.0})
        return upload_id, linea

    def test_gratuito_acepta_seis_segundos(self):
        upload_id, linea = self._sesion_con_audio(6, imagenes=2)
        resp = self.client.post(
            "/renderizar/iniciar",
            json={"upload_id": upload_id, "linea_tiempo": linea, "es_premium": True},
            headers={"X-Ecosistema-Plan": "free"},
        )
        data = resp.get_json()
        self.assertIn(resp.status_code, (200, 202), data)
        self.assertNotIn("error", data)

    def test_gratuito_rechaza_audio_largo_aunque_el_cliente_diga_premium(self):
        upload_id, linea = self._sesion_con_audio(12, imagenes=1)
        resp = self.client.post(
            "/renderizar/iniciar",
            json={
                "upload_id": upload_id,
                "linea_tiempo": linea,
                "es_premium": True,
                "sin_marca_agua": True,
            },
            headers={"X-Ecosistema-Plan": "free"},
        )
        data = resp.get_json()
        self.assertEqual(resp.status_code, 403, data)
        self.assertIn("Premium", data.get("error", ""))
        self.assertIn(upload_id, server.RENDER_SESIONES)

    def test_gratuito_rechaza_cuarta_imagen(self):
        upload_id, linea = self._sesion_con_audio(6, imagenes=4)
        resp = self.client.post(
            "/renderizar/iniciar",
            json={"upload_id": upload_id, "linea_tiempo": linea},
            headers={"X-Ecosistema-Plan": "free"},
        )
        self.assertEqual(resp.status_code, 403)
        self.assertIn("imágenes", resp.get_json().get("error", ""))

    def test_premium_acepta_doce_segundos_y_varias_escenas(self):
        upload_id, linea = self._sesion_con_audio(12, imagenes=4)
        resp = self.client.post(
            "/renderizar/iniciar",
            json={"upload_id": upload_id, "linea_tiempo": linea, "es_premium": False},
            headers={"X-Ecosistema-Plan": "premium"},
        )
        data = resp.get_json()
        self.assertIn(resp.status_code, (200, 202), data)


if __name__ == "__main__":
    unittest.main()
