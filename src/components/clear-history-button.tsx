import { clearRecentGames } from "../lib/recent-games";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "./ui/alert-dialog";

export function ClearHistoryButton() {
  return <AlertDialog>
    <AlertDialogTrigger className="fresh-browse-button">Clear history</AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Clear your game history?</AlertDialogTitle>
        <AlertDialogDescription>This removes all games from History and Continue playing. You can add them again by playing.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={clearRecentGames}>Clear history</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}