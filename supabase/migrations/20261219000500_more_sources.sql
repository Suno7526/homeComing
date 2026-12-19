-- 청약홈(공공지원민간임대·민간임대) 출처 추가. 청년안심주택은 기존 'seoul_youth'를 쓴다.
alter type public.notice_source add value if not exists 'applyhome';
