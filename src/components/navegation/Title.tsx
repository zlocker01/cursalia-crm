interface TitleProps {
  text: string;
}

export const Title: React.FC<TitleProps> = ({ text }) => {
  return (
    <h1 className="text-primary font-semibold my-2 text-2xl font-serif">
      {text}
    </h1>
  );
};
