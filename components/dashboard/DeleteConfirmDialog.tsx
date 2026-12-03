"use client";

import { DeleteOutlineRounded } from "@mui/icons-material";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import { useTranslation } from "@/components/i18n/LanguageProvider";

type DeleteConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
  title?: string;
  description?: string;
};

export default function DeleteConfirmDialog({
  open,
  onClose,
  onConfirm,
  loading = false,
  title = "Are you sure you want to delete?",
  description = "This action cannot be undone.",
}: DeleteConfirmDialogProps) {
  const { language } = useTranslation();
  const german = language === "de";
  return (
    <Dialog open={open} onClose={loading ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" fontSize="var(--fs-13)">
          {description}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={loading} sx={{ textTransform: "none" }}>
          {german ? "Abbrechen" : "Cancel"}
        </Button>
        <Button
          variant="contained"
          color="error"
          startIcon={<DeleteOutlineRounded />}
          onClick={onConfirm}
          disabled={loading}
          sx={{ textTransform: "none" }}
        >
          {loading ? (german ? "Wird gelöscht …" : "Deleting…") : (german ? "Löschen" : "Delete")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
